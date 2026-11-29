import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db/pool.js';
import { requireAuth } from '../lib/auth.js';
import { httpError } from '../lib/queue.js';
import { clearSettingsCache } from '../lib/settings.js';

export const adminRouter = Router();
adminRouter.use(requireAuth('admin'));

const str = (v, max = 100) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

/** Builds "SET a = $1, b = $2" from the allowed fields that are present. */
function setClause(body, fields) {
  const cols = [];
  const vals = [];
  for (const [key, col, check] of fields) {
    if (body[key] === undefined) continue;
    const v = check(body[key]);
    if (v === undefined) throw httpError(400, `Invalid value for ${key}`);
    vals.push(v);
    cols.push(`${col} = $${vals.length}`);
  }
  if (!cols.length) throw httpError(400, 'Nothing to change');
  return { sql: cols.join(', '), vals };
}

const bool = (v) => (typeof v === 'boolean' ? v : undefined);
const posNum = (max) => (v) => (Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) <= max ? Number(v) : undefined);
const time = (v) => (typeof v === 'string' && TIME.test(v) ? v : undefined);
const text = (max) => (v) => { const s = str(v, max); return s ? s : undefined; };
/** A list of short texts (e.g. departments): trimmed, no blanks or duplicates. */
const textList = (maxItems, maxLen) => (v) => {
  if (!Array.isArray(v) || v.length > maxItems) return undefined;
  const list = [...new Set(v.map((x) => str(x, maxLen)).filter(Boolean))];
  return list;
};

// ---------- Services and transaction types ----------

adminRouter.get('/services', async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT s.*, COALESCE(json_agg(json_build_object('id', t.id, 'name', t.name, 'isActive', t.is_active) ORDER BY t.id)
           FILTER (WHERE t.id IS NOT NULL), '[]') AS transaction_types
    FROM services s LEFT JOIN transaction_types t ON t.service_id = s.id
    GROUP BY s.id ORDER BY s.id`);
  res.json(rows);
});

adminRouter.patch('/services/:id', async (req, res) => {
  const { sql, vals } = setClause(req.body ?? {}, [
    ['name', 'name', text(60)],
    ['description', 'description', (v) => str(v, 200) ?? undefined],
    ['avgServiceMinutes', 'avg_service_minutes', posNum(120)],
    ['isActive', 'is_active', bool],
    ['publicKiosk', 'public_kiosk', bool],
    ['cutoffTime', 'cutoff_time', time],
    ['askDepartment', 'ask_department', bool],
  ]);
  vals.push(Number(req.params.id));
  const { rowCount } = await pool.query(`UPDATE services SET ${sql} WHERE id = $${vals.length}`, vals);
  if (!rowCount) throw httpError(404, 'Service not found');
  res.json({ ok: true });
});

adminRouter.post('/services/:id/transaction-types', async (req, res) => {
  const name = str(req.body?.name, 60);
  if (!name) throw httpError(400, 'Name is required');
  try {
    const { rows } = await pool.query(
      'INSERT INTO transaction_types (service_id, name) VALUES ($1, $2) RETURNING id', [Number(req.params.id), name]);
    res.status(201).json({ id: rows[0].id });
  } catch (err) {
    if (err.code === '23505') throw httpError(409, 'That transaction already exists for this service');
    if (err.code === '23503') throw httpError(404, 'Service not found');
    throw err;
  }
});

adminRouter.patch('/transaction-types/:id', async (req, res) => {
  const { sql, vals } = setClause(req.body ?? {}, [['name', 'name', text(60)], ['isActive', 'is_active', bool]]);
  vals.push(Number(req.params.id));
  const { rowCount } = await pool.query(`UPDATE transaction_types SET ${sql} WHERE id = $${vals.length}`, vals);
  if (!rowCount) throw httpError(404, 'Transaction not found');
  res.json({ ok: true });
});

// ---------- Staff accounts ----------

adminRouter.get('/users', async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT u.id, u.full_name, u.username, u.role, u.service_id, u.window_no, u.is_active, u.departments, u.window_status,
           s.name AS service_name
    FROM users u LEFT JOIN services s ON s.id = u.service_id ORDER BY u.role, u.full_name`);
  res.json(rows);
});

function validateUser(b, creating) {
  if (creating || b.password !== undefined) {
    if (typeof b.password !== 'string' || b.password.length < 8) throw httpError(400, 'Password must be at least 8 characters');
  }
  if (b.role !== undefined && !['staff', 'admin'].includes(b.role)) throw httpError(400, 'Role must be staff or admin');
  if (creating && b.role === 'staff' && !b.serviceId) throw httpError(400, 'Staff need a service');
}

adminRouter.post('/users', async (req, res) => {
  const b = req.body ?? {};
  const fullName = str(b.fullName);
  const username = str(b.username, 60)?.toLowerCase();
  if (!fullName || !username) throw httpError(400, 'Full name and username are required');
  validateUser(b, true);
  try {
    const { rows } = await pool.query(
      `INSERT INTO users (full_name, username, password_hash, role, service_id, window_no, departments)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [fullName, username, await bcrypt.hash(b.password, 10), b.role,
       b.serviceId ? Number(b.serviceId) : null, b.windowNo ? Number(b.windowNo) : null,
       textList(20, 120)(b.departments ?? []) ?? []]);
    res.status(201).json({ id: rows[0].id });
  } catch (err) {
    if (err.code === '23505') throw httpError(409, 'That username is already taken');
    throw err;
  }
});

adminRouter.patch('/users/:id', async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body ?? {};
  validateUser(b, false);
  if (id === req.user.id && (b.isActive === false || b.role === 'staff')) {
    throw httpError(400, 'You cannot disable or demote your own account');
  }
  const fields = [
    ['fullName', 'full_name', text(100)],
    ['role', 'role', (v) => v],
    ['serviceId', 'service_id', (v) => (v === null ? null : posNum(1e6)(v))],
    ['windowNo', 'window_no', (v) => (v === null ? null : posNum(99)(v))],
    ['isActive', 'is_active', bool],
    ['departments', 'departments', textList(20, 120)],
  ];
  const body = { ...b };
  if (b.password !== undefined) {
    body.passwordHash = await bcrypt.hash(b.password, 10);
    fields.push(['passwordHash', 'password_hash', (v) => v]);
  }
  const { sql, vals } = setClause(body, fields);
  vals.push(id);
  const { rowCount } = await pool.query(`UPDATE users SET ${sql} WHERE id = $${vals.length}`, vals);
  if (!rowCount) throw httpError(404, 'Account not found');
  res.json({ ok: true });
});

// ---------- Office settings ----------

adminRouter.get('/settings', async (_req, res) => {
  const { rows } = await pool.query('SELECT * FROM settings WHERE id = 1');
  res.json(rows[0]);
});

adminRouter.patch('/settings', async (req, res) => {
  const { sql, vals } = setClause(req.body ?? {}, [
    ['openTime', 'open_time', time],
    ['graceMinutes', 'grace_minutes', posNum(60)],
    ['alertThreshold', 'alert_threshold', posNum(20)],
    ['dataRetentionDays', 'data_retention_days', posNum(365)],
    ['displayNotice', 'display_notice', text(200)],
    ['priorityEnabled', 'priority_enabled', bool],
    ['departments', 'departments', (v) => { const l = textList(30, 120)(v); return l?.length ? l : undefined; }],
  ]);
  await pool.query(`UPDATE settings SET ${sql} WHERE id = 1`, vals);
  clearSettingsCache();
  res.json({ ok: true });
});

// ---------- Reports ----------

// GET /api/admin/reports?from=YYYY-MM-DD&to=YYYY-MM-DD (default: today)
adminRouter.get('/reports', async (req, res) => {
  const day = /^\d{4}-\d{2}-\d{2}$/;
  const from = day.test(req.query.from ?? '') ? req.query.from : null;
  const to = day.test(req.query.to ?? '') ? req.query.to : from;
  const range = [from, to];
  const dateCond = `t.queue_date BETWEEN COALESCE($1::date, CURRENT_DATE) AND COALESCE($2::date, CURRENT_DATE)`;

  const [byService, byType, byHour, byStaff, byDepartment, ratings, comments] = await Promise.all([
    pool.query(`
      SELECT s.id, s.name, s.prefix,
        count(t.id)::int AS total,
        count(*) FILTER (WHERE t.status = 'served')::int AS served,
        count(*) FILTER (WHERE t.status = 'skipped')::int AS skipped,
        count(*) FILTER (WHERE t.status = 'transferred')::int AS transferred,
        count(*) FILTER (WHERE t.status = 'cancelled')::int AS cancelled,
        count(*) FILTER (WHERE t.status IN ('waiting','called'))::int AS still_waiting,
        count(*) FILTER (WHERE t.is_priority)::int AS priority,
        count(t.rating)::int AS ratings,
        round(avg(t.rating)::numeric, 2) AS avg_rating,
        round(avg(EXTRACT(EPOCH FROM (t.called_at - t.created_at)) / 60) FILTER (WHERE t.called_at IS NOT NULL)::numeric, 1) AS avg_wait_min,
        round(avg(EXTRACT(EPOCH FROM (t.served_at - t.called_at)) / 60) FILTER (WHERE t.status = 'served')::numeric, 1) AS avg_service_min
      FROM services s LEFT JOIN tickets t ON t.service_id = s.id AND ${dateCond}
      GROUP BY s.id ORDER BY s.id`, range),
    pool.query(`
      SELECT s.name AS service, COALESCE(tt.name, '(not specified)') AS transaction_type, count(*)::int AS total
      FROM tickets t JOIN services s ON s.id = t.service_id LEFT JOIN transaction_types tt ON tt.id = t.transaction_type_id
      WHERE ${dateCond} GROUP BY 1, 2 ORDER BY 3 DESC`, range),
    pool.query(`
      SELECT EXTRACT(HOUR FROM t.created_at AT TIME ZONE 'Asia/Manila')::int AS hour, count(*)::int AS total
      FROM tickets t WHERE ${dateCond} GROUP BY 1 ORDER BY 1`, range),
    pool.query(`
      SELECT u.full_name AS staff, u.window_no, count(*)::int AS served,
        round(avg(EXTRACT(EPOCH FROM (t.served_at - t.called_at)) / 60)::numeric, 1) AS avg_service_min
      FROM tickets t JOIN users u ON u.id = t.served_by
      WHERE ${dateCond} AND t.status = 'served' GROUP BY u.id ORDER BY served DESC`, range),
    pool.query(`
      SELECT t.department, count(*)::int AS total, count(*) FILTER (WHERE t.status = 'served')::int AS served,
        round(avg(EXTRACT(EPOCH FROM (t.called_at - t.created_at)) / 60) FILTER (WHERE t.called_at IS NOT NULL)::numeric, 1) AS avg_wait_min
      FROM tickets t WHERE ${dateCond} AND t.department IS NOT NULL GROUP BY 1 ORDER BY 2 DESC`, range),
    pool.query(`
      SELECT t.rating, count(*)::int AS total FROM tickets t
      WHERE ${dateCond} AND t.rating IS NOT NULL GROUP BY 1 ORDER BY 1 DESC`, range),
    pool.query(`
      SELECT t.rating, t.feedback, s.name AS service, t.rated_at FROM tickets t JOIN services s ON s.id = t.service_id
      WHERE ${dateCond} AND t.feedback IS NOT NULL ORDER BY t.rated_at DESC LIMIT 50`, range),
  ]);
  res.json({
    from: from ?? 'today', to: to ?? 'today',
    byService: byService.rows, byTransactionType: byType.rows, byHour: byHour.rows, byStaff: byStaff.rows,
    byDepartment: byDepartment.rows, ratings: ratings.rows, comments: comments.rows,
  });
});
