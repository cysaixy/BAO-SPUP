import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth } from '../lib/auth.js';
import { createTicket, formatNumber, httpError, QUEUE_ORDER, withTx } from '../lib/queue.js';
import { queueChanged, ticketCalled, ticketTransferred } from '../lib/realtime.js';
import { getSettings } from '../lib/settings.js';
import { checkDepartment } from './tickets.js';

export const staffRouter = Router();
staffRouter.use(requireAuth('staff', 'admin'));

// Staff work on their own service; admins pick one with ?serviceId= or body.serviceId
function serviceOf(req) {
  const id = req.user.role === 'admin' ? Number(req.query.serviceId ?? req.body?.serviceId ?? req.user.serviceId) : req.user.serviceId;
  if (!Number.isInteger(id)) throw httpError(400, 'Choose a service');
  return id;
}

const TICKET_COLS = `t.id, t.ticket_code, t.queue_number, t.status, t.client_type, t.client_id_no, t.client_name,
  t.contact_no, t.called_at, t.window_no, t.transferred_from_id, t.is_priority, t.department, s.prefix, tt.name AS transaction_type`;
const TICKET_FROM = `FROM tickets t JOIN services s ON s.id = t.service_id LEFT JOIN transaction_types tt ON tt.id = t.transaction_type_id`;

const shape = (r) => r && ({
  id: r.id, code: r.ticket_code, number: formatNumber(r.prefix, r.queue_number), status: r.status,
  clientType: r.client_type, clientIdNo: r.client_id_no, clientName: r.client_name, contactNo: r.contact_no,
  transactionType: r.transaction_type, calledAt: r.called_at, windowNo: r.window_no, transferred: !!r.transferred_from_id,
  isPriority: r.is_priority, department: r.department,
});

// GET /api/staff/queue — my current ticket, waiting list, skipped today, and today's counts
staffRouter.get('/queue', async (req, res) => {
  const serviceId = serviceOf(req);
  const [current, waiting, skipped, counts, services, me] = await Promise.all([
    pool.query(`SELECT ${TICKET_COLS} ${TICKET_FROM}
      WHERE t.service_id = $1 AND t.queue_date = CURRENT_DATE AND t.status = 'called' AND t.served_by = $2
      ORDER BY t.called_at DESC LIMIT 1`, [serviceId, req.user.id]),
    pool.query(`SELECT ${TICKET_COLS} ${TICKET_FROM}
      WHERE t.service_id = $1 AND t.queue_date = CURRENT_DATE AND t.status = 'waiting' ORDER BY t.is_priority DESC, t.sort_time, t.id`, [serviceId]),
    pool.query(`SELECT ${TICKET_COLS} ${TICKET_FROM}
      WHERE t.service_id = $1 AND t.queue_date = CURRENT_DATE AND t.status = 'skipped' ORDER BY t.called_at DESC`, [serviceId]),
    pool.query(`SELECT status, count(*)::int AS n FROM tickets WHERE service_id = $1 AND queue_date = CURRENT_DATE GROUP BY status`, [serviceId]),
    pool.query(`SELECT id, name, prefix, ask_department FROM services WHERE is_active ORDER BY id`),
    pool.query(`SELECT window_status, departments FROM users WHERE id = $1`, [req.user.id]),
  ]);
  const settings = await getSettings();
  res.json({
    serviceId,
    current: shape(current.rows[0]) ?? null,
    waiting: waiting.rows.map(shape),
    skipped: skipped.rows.map(shape),
    counts: Object.fromEntries(counts.rows.map((r) => [r.status, r.n])),
    services: services.rows,
    graceMinutes: settings.grace_minutes,
    priorityEnabled: settings.priority_enabled,
    departments: settings.departments,
    windowStatus: me.rows[0]?.window_status ?? 'open',
    myDepartments: me.rows[0]?.departments ?? [],
  });
});

// POST /api/staff/call-next — call the next waiting ticket in my service
staffRouter.post('/call-next', async (req, res) => {
  const serviceId = serviceOf(req);
  const ticket = await withTx(async (db) => {
    const busy = await db.query(
      `SELECT 1 FROM tickets WHERE served_by = $1 AND status = 'called' AND queue_date = CURRENT_DATE`, [req.user.id]);
    if (busy.rows[0]) throw httpError(409, 'Finish the current client first (Serve, Skip or Transfer)');
    // Calling a client means the window is working again
    const { rows: [me] } = await db.query(
      `UPDATE users SET status_changed_at = CASE WHEN window_status = 'open' THEN status_changed_at ELSE now() END,
         window_status = 'open'
       WHERE id = $1 RETURNING departments`, [req.user.id]);
    // Assessment staff assigned to departments call only those departments (and clients with no department)
    const { rows: [svc] } = await db.query('SELECT ask_department FROM services WHERE id = $1', [serviceId]);
    const depts = svc?.ask_department && me?.departments?.length ? me.departments : null;
    const { rows } = await db.query(
      `SELECT id FROM tickets WHERE service_id = $1 AND queue_date = CURRENT_DATE AND status = 'waiting'
         AND ($2::text[] IS NULL OR department IS NULL OR department = ANY($2))
       ORDER BY ${QUEUE_ORDER} LIMIT 1 FOR UPDATE SKIP LOCKED`, [serviceId, depts]);
    if (!rows[0]) return null;
    await db.query(
      `UPDATE tickets SET status = 'called', called_at = now(), served_by = $2, window_no = $3 WHERE id = $1`,
      [rows[0].id, req.user.id, req.user.windowNo ?? null]);
    return rows[0].id;
  });
  if (!ticket) return res.json({ current: null, message: 'No one is waiting for your window' });
  const { rows } = await pool.query(`SELECT ${TICKET_COLS} ${TICKET_FROM} WHERE t.id = $1`, [ticket]);
  res.json({ current: shape(rows[0]) });
  await ticketCalled(ticket);
  await queueChanged(serviceId);
});

// PATCH /api/staff/tickets/:id — { action: 'serve' | 'skip' | 'recall' | 'requeue' }
//   serve:   called -> served
//   skip:    called -> skipped (client didn't come within the grace period)
//   recall:  called -> called again (announce again, resets called_at)
//   requeue: skipped -> waiting, moved back 3 places (late client arrived)
staffRouter.patch('/tickets/:id', async (req, res) => {
  const id = Number(req.params.id);
  const action = req.body?.action;
  const serviceId = serviceOf(req);

  const result = await withTx(async (db) => {
    const { rows } = await db.query(
      `SELECT id, status, service_id, served_by, is_priority FROM tickets WHERE id = $1 AND queue_date = CURRENT_DATE FOR UPDATE`, [id]);
    const t = rows[0];
    if (!t || t.service_id !== serviceId) throw httpError(404, 'Ticket not found in your queue');

    if (['serve', 'skip', 'recall'].includes(action)) {
      if (t.status !== 'called') throw httpError(409, 'Only a called ticket can be served, skipped or recalled');
      if (req.user.role !== 'admin' && t.served_by !== req.user.id) throw httpError(403, 'This client was called by another window');
    }

    if (action === 'serve') {
      await db.query(`UPDATE tickets SET status = 'served', served_at = now() WHERE id = $1`, [id]);
      await db.query('DELETE FROM push_subscriptions WHERE ticket_id = $1', [id]);
    } else if (action === 'skip') {
      await db.query(`UPDATE tickets SET status = 'skipped' WHERE id = $1`, [id]);
    } else if (action === 'recall') {
      await db.query(`UPDATE tickets SET called_at = now() WHERE id = $1`, [id]);
    } else if (action === 'requeue') {
      if (t.status !== 'skipped') throw httpError(409, 'Only a skipped ticket can be put back in line');
      // Place it after the 3rd waiting ticket (or at the end if fewer are waiting)
      // (counted among clients in the same lane, priority or regular)
      const after = await db.query(
        `SELECT sort_time FROM tickets WHERE service_id = $1 AND queue_date = CURRENT_DATE AND status = 'waiting' AND is_priority = $2
         ORDER BY sort_time, id LIMIT 1 OFFSET 2`, [serviceId, t.is_priority]);
      const last = after.rows[0] ? null : await db.query(
        `SELECT max(sort_time) AS m FROM tickets WHERE service_id = $1 AND queue_date = CURRENT_DATE AND status = 'waiting' AND is_priority = $2`,
        [serviceId, t.is_priority]);
      const base = after.rows[0]?.sort_time ?? last.rows[0].m;
      await db.query(
        `UPDATE tickets SET status = 'waiting', served_by = NULL, window_no = NULL, called_at = NULL, near_notified_at = NULL,
           sort_time = COALESCE($2::timestamptz + interval '1 millisecond', now()) WHERE id = $1`, [id, base]);
    } else if (action === 'priority') {
      // Staff can add or remove priority (e.g. no senior/PWD ID shown) while the client is waiting
      if (t.status !== 'waiting') throw httpError(409, 'Priority can only be changed while the client is waiting');
      await db.query('UPDATE tickets SET is_priority = $2, near_notified_at = NULL WHERE id = $1', [id, req.body?.value === true]);
    } else {
      throw httpError(400, 'Unknown action');
    }
    return { ok: true };
  });
  res.json(result);
  if (action === 'recall') await ticketCalled(id);
  else await queueChanged(serviceId);
});

// POST /api/staff/tickets/:id/transfer — { toServiceId, transactionTypeId? }
// Ends this ticket as 'transferred' and opens one in the other service, keeping the client's original place.
staffRouter.post('/tickets/:id/transfer', async (req, res) => {
  const id = Number(req.params.id);
  const toServiceId = Number(req.body?.toServiceId);
  const serviceId = serviceOf(req);
  if (!Number.isInteger(toServiceId) || toServiceId === serviceId) throw httpError(400, 'Choose another service to transfer to');

  const code = await withTx(async (db) => {
    const { rows } = await db.query(
      `SELECT * FROM tickets WHERE id = $1 AND queue_date = CURRENT_DATE FOR UPDATE`, [id]);
    const t = rows[0];
    if (!t || t.service_id !== serviceId) throw httpError(404, 'Ticket not found in your queue');
    if (t.status !== 'called') throw httpError(409, 'Only the client you are serving can be transferred');
    await db.query(`UPDATE tickets SET status = 'transferred', served_at = now() WHERE id = $1`, [id]);
    const newCode = await createTicket({
      serviceId: toServiceId,
      transactionTypeId: req.body?.transactionTypeId || null,
      clientType: t.client_type, clientIdNo: t.client_id_no, clientName: t.client_name, contactNo: t.contact_no,
      isPriority: t.is_priority,
      department: (await db.query('SELECT ask_department FROM services WHERE id = $1', [toServiceId])).rows[0]?.ask_department
        ? t.department : null,
    }, { db, ignoreCutoff: true, sortTime: t.created_at, transferredFromId: t.id });
    // The client keeps getting alerts on the new ticket
    await db.query(
      `UPDATE push_subscriptions SET ticket_id = (SELECT id FROM tickets WHERE ticket_code = $2) WHERE ticket_id = $1`,
      [id, newCode]);
    return { newCode, oldCode: t.ticket_code };
  });
  const { rows } = await pool.query(`SELECT ${TICKET_COLS} ${TICKET_FROM} WHERE t.ticket_code = $1`, [code.newCode]);
  res.status(201).json({ newTicket: shape(rows[0]) });
  ticketTransferred(code.oldCode, code.newCode);
  await queueChanged(serviceId);
  await queueChanged(toServiceId);
});

// POST /api/staff/walk-in — add a client at the counter (ignores cutoff)
staffRouter.post('/walk-in', async (req, res) => {
  const b = req.body ?? {};
  const serviceId = serviceOf(req);
  const clientType = ['student', 'employee', 'visitor'].includes(b.clientType) ? b.clientType : 'visitor';
  const clientName = String(b.clientName ?? '').trim().slice(0, 100);
  if (!clientName) throw httpError(400, 'Name is required');
  const settings = await getSettings();
  const department = await checkDepartment(serviceId, String(b.department ?? '').trim(), settings);
  const code = await createTicket({
    serviceId, clientType, clientName, department,
    isPriority: settings.priority_enabled && b.isPriority === true,
    transactionTypeId: b.transactionTypeId || null,
    clientIdNo: String(b.clientIdNo ?? '').trim().slice(0, 30) || null,
    contactNo: String(b.contactNo ?? '').trim().slice(0, 20) || null,
  }, { ignoreCutoff: true });
  const { rows } = await pool.query(`SELECT ${TICKET_COLS} ${TICKET_FROM} WHERE t.ticket_code = $1`, [code]);
  res.status(201).json({ ticket: shape(rows[0]) });
  await queueChanged(serviceId);
});

// POST /api/staff/status — { status: 'open' | 'break' | 'closed' } my window's status (shown on the TV)
staffRouter.post('/status', async (req, res) => {
  const status = req.body?.status;
  if (!['open', 'break', 'closed'].includes(status)) throw httpError(400, 'Status must be open, break or closed');
  if (status !== 'open') {
    const busy = await pool.query(
      `SELECT 1 FROM tickets WHERE served_by = $1 AND status = 'called' AND queue_date = CURRENT_DATE`, [req.user.id]);
    if (busy.rows[0]) throw httpError(409, 'Finish the current client first (Serve, Skip or Transfer)');
  }
  const { rows } = await pool.query(
    `UPDATE users SET window_status = $2, status_changed_at = now() WHERE id = $1 RETURNING service_id`, [req.user.id, status]);
  res.json({ ok: true, windowStatus: status });
  if (rows[0]?.service_id) await queueChanged(rows[0].service_id);
});
