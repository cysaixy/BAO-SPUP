import { randomBytes } from 'node:crypto';
import { pool } from '../db/pool.js';

export function httpError(status, message) {
  return Object.assign(new Error(message), { status, expose: true });
}

export const formatNumber = (prefix, n) => `${prefix}-${String(n).padStart(3, '0')}`;

const newCode = () => randomBytes(6).toString('base64url');

/**
 * Creates a ticket with the next number for the service, atomically.
 * Options: db (run inside the caller's transaction), ignoreCutoff (walk-ins, transfers),
 * sortTime (keeps a transferred client's place), transferredFromId.
 */
export async function createTicket(
  { serviceId, transactionTypeId, clientType, clientIdNo, clientName, contactNo },
  { db: outer, ignoreCutoff = false, sortTime = null, transferredFromId = null } = {},
) {
  const db = outer ?? (await pool.connect());
  try {
    if (!outer) await db.query('BEGIN');
    const svc = await db.query(
      'SELECT id, prefix, cutoff_time, (LOCALTIME > cutoff_time) AS past_cutoff FROM services WHERE id = $1 AND is_active',
      [serviceId],
    );
    if (!svc.rows[0]) throw httpError(404, 'Service not found');
    if (svc.rows[0].past_cutoff && !ignoreCutoff) throw httpError(409, 'This service has stopped accepting tickets for today');

    if (transactionTypeId) {
      const tt = await db.query('SELECT 1 FROM transaction_types WHERE id = $1 AND service_id = $2 AND is_active', [transactionTypeId, serviceId]);
      if (!tt.rows[0]) throw httpError(400, 'Invalid transaction type for this service');
    }

    const counter = await db.query(
      `INSERT INTO daily_counters (service_id, queue_date, last_number)
       VALUES ($1, CURRENT_DATE, 1)
       ON CONFLICT (service_id, queue_date)
       DO UPDATE SET last_number = daily_counters.last_number + 1
       RETURNING last_number`,
      [serviceId],
    );
    const { rows } = await db.query(
      `INSERT INTO tickets (ticket_code, service_id, transaction_type_id, queue_number,
                            client_type, client_id_no, client_name, contact_no, sort_time, transferred_from_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8, COALESCE($9, now()), $10) RETURNING id, ticket_code`,
      [newCode(), serviceId, transactionTypeId || null, counter.rows[0].last_number,
       clientType, clientIdNo || null, clientName, contactNo || null, sortTime, transferredFromId],
    );
    if (!outer) await db.query('COMMIT');
    return rows[0].ticket_code;
  } catch (err) {
    if (!outer) await db.query('ROLLBACK');
    if (err.code === '23505' && err.constraint === 'one_active_ticket_per_service') {
      throw httpError(409, outer ? 'This client already has an active ticket for that service' : 'You already have an active ticket for this service');
    }
    throw err;
  } finally {
    if (!outer) db.release();
  }
}

/** Runs fn(db) inside a transaction. */
export async function withTx(fn) {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const result = await fn(db);
    await db.query('COMMIT');
    return result;
  } catch (err) {
    await db.query('ROLLBACK');
    throw err;
  } finally {
    db.release();
  }
}

/** Ticket status with position, now serving and estimated wait. */
export async function getTicketStatus(code) {
  const { rows } = await pool.query(
    `SELECT t.id, t.ticket_code, t.queue_number, t.status, t.client_name, t.created_at, t.sort_time,
            t.service_id, s.name AS service_name, s.prefix, s.avg_service_minutes,
            tt.name AS transaction_type,
            (SELECT nt.ticket_code FROM tickets nt WHERE nt.transferred_from_id = t.id LIMIT 1) AS transferred_to,
            (SELECT count(*)::int FROM tickets w
               WHERE w.service_id = t.service_id AND w.queue_date = t.queue_date
                 AND w.status = 'waiting' AND (w.sort_time, w.id) < (t.sort_time, t.id)) AS ahead,
            (SELECT c.queue_number FROM tickets c
               WHERE c.service_id = t.service_id AND c.queue_date = t.queue_date AND c.status IN ('called','served')
               ORDER BY c.called_at DESC NULLS LAST LIMIT 1) AS now_serving
     FROM tickets t
     JOIN services s ON s.id = t.service_id
     LEFT JOIN transaction_types tt ON tt.id = t.transaction_type_id
     WHERE t.ticket_code = $1`,
    [code],
  );
  const t = rows[0];
  if (!t) return null;
  const waiting = t.status === 'waiting';
  const estMinutes = waiting ? Math.round(t.ahead * Number(t.avg_service_minutes)) : 0;
  return {
    code: t.ticket_code,
    number: formatNumber(t.prefix, t.queue_number),
    status: t.status,
    service: t.service_name,
    transactionType: t.transaction_type,
    clientName: t.client_name,
    position: waiting ? t.ahead + 1 : null,
    nowServing: t.now_serving ? formatNumber(t.prefix, t.now_serving) : null,
    estimatedWaitMinutes: estMinutes,
    comeBackBy: waiting ? new Date(Date.now() + Math.max(estMinutes - 10, 0) * 60000).toISOString() : null,
    transferredTo: t.transferred_to,
    createdAt: t.created_at,
  };
}
