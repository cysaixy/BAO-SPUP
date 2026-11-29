import { randomBytes } from 'node:crypto';
import { pool } from '../db/pool.js';

export function httpError(status, message) {
  return Object.assign(new Error(message), { status, expose: true });
}

/** Waiting-line order: priority clients (senior, PWD, pregnant) first, then by time taken. */
export const QUEUE_ORDER = 'is_priority DESC, sort_time, id';

export const formatNumber = (prefix, n) => `${prefix}-${String(n).padStart(3, '0')}`;

const newCode = () => randomBytes(6).toString('base64url');

/**
 * Creates a ticket with the next number for the service, atomically.
 * Options: db (run inside the caller's transaction), ignoreCutoff (walk-ins, transfers),
 * sortTime (keeps a transferred client's place), transferredFromId.
 */
export async function createTicket(
  { serviceId, transactionTypeId, clientType, clientIdNo, clientName, contactNo, isPriority = false, department = null },
  { db: outer, ignoreCutoff = false, sortTime = null, transferredFromId = null } = {},
) {
  const db = outer ?? pool;
  // One statement does the checks, takes the next number and inserts the ticket. The counter row is
  // locked only while this statement runs (milliseconds), not across network round trips, so many
  // clients can take numbers at the same moment without waiting in single file. It is atomic: if the
  // insert fails (e.g. duplicate active ticket), the number is not used up.
  let rows;
  try {
    ({ rows } = await db.query(
      `WITH svc AS (
         SELECT s.id FROM services s
         WHERE s.id = $2 AND s.is_active AND ($10::boolean OR LOCALTIME <= s.cutoff_time)
           AND ($3::int IS NULL OR EXISTS (
                 SELECT 1 FROM transaction_types tt WHERE tt.id = $3 AND tt.service_id = s.id AND tt.is_active))
       ), counter AS (
         INSERT INTO daily_counters (service_id, queue_date, last_number)
         SELECT id, CURRENT_DATE, 1 FROM svc
         ON CONFLICT (service_id, queue_date) DO UPDATE SET last_number = daily_counters.last_number + 1
         RETURNING last_number
       )
       INSERT INTO tickets (ticket_code, service_id, transaction_type_id, queue_number,
                            client_type, client_id_no, client_name, contact_no, sort_time, transferred_from_id,
                            is_priority, department)
       SELECT $1, $2, $3, counter.last_number, $4, $5, $6, $7, COALESCE($8::timestamptz, now()), $9, $11, $12
       FROM counter
       RETURNING ticket_code`,
      [newCode(), serviceId, transactionTypeId || null, clientType, clientIdNo || null, clientName,
       contactNo || null, sortTime, transferredFromId, ignoreCutoff, !!isPriority, department || null],
    ));
  } catch (err) {
    if (err.code === '23505' && err.constraint === 'one_active_ticket_per_service') {
      throw httpError(409, outer ? 'This client already has an active ticket for that service' : 'You already have an active ticket for this service');
    }
    throw err;
  }
  if (rows[0]) return rows[0].ticket_code;

  // Nothing inserted: find out why, for a clear message
  const { rows: [s] } = await db.query(
    'SELECT is_active, (LOCALTIME > cutoff_time) AS past_cutoff FROM services WHERE id = $1', [serviceId]);
  if (!s || !s.is_active) throw httpError(404, 'Service not found');
  if (s.past_cutoff && !ignoreCutoff) throw httpError(409, 'This service has stopped accepting tickets for today');
  throw httpError(400, 'Invalid transaction type for this service');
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
            t.is_priority, t.department, t.rating,
            t.service_id, s.name AS service_name, s.prefix, s.avg_service_minutes,
            tt.name AS transaction_type,
            (SELECT nt.ticket_code FROM tickets nt WHERE nt.transferred_from_id = t.id LIMIT 1) AS transferred_to,
            (SELECT count(*)::int FROM tickets w
               WHERE w.service_id = t.service_id AND w.queue_date = t.queue_date
                 AND w.status = 'waiting'
                 AND (NOT w.is_priority, w.sort_time, w.id) < (NOT t.is_priority, t.sort_time, t.id)) AS ahead,
            (SELECT c.queue_number FROM tickets c
               WHERE c.service_id = t.service_id AND c.queue_date = t.queue_date AND c.status IN ('called','served')
               ORDER BY c.called_at DESC NULLS LAST LIMIT 1) AS now_serving,
            (SELECT c.window_no FROM tickets c
               WHERE c.id = t.id AND c.status = 'called') AS called_window,
            -- Feedback loop: today's real average service time (last 20 served), when there's enough data
            (SELECT CASE WHEN count(*) >= 3 THEN avg(EXTRACT(EPOCH FROM (r.served_at - r.called_at)) / 60) END
               FROM (SELECT served_at, called_at FROM tickets
                     WHERE service_id = t.service_id AND queue_date = t.queue_date AND status = 'served'
                       AND called_at IS NOT NULL ORDER BY served_at DESC LIMIT 20) r) AS actual_avg_minutes,
            -- How many windows have been calling this service in the last 30 minutes
            -- (windows on break or closed are not counted)
            (SELECT count(DISTINCT x.served_by)::int FROM tickets x JOIN users u ON u.id = x.served_by
               WHERE x.service_id = t.service_id AND x.queue_date = t.queue_date
                 AND x.called_at > now() - interval '30 minutes' AND u.window_status = 'open') AS open_windows
     FROM tickets t
     JOIN services s ON s.id = t.service_id
     LEFT JOIN transaction_types tt ON tt.id = t.transaction_type_id
     WHERE t.ticket_code = $1`,
    [code],
  );
  const t = rows[0];
  if (!t) return null;
  const waiting = t.status === 'waiting';
  const perClient = Number(t.actual_avg_minutes ?? t.avg_service_minutes);
  const windows = Math.max(1, t.open_windows || 1);
  const estMinutes = waiting ? Math.round((t.ahead * perClient) / windows) : 0;
  return {
    id: t.id,
    serviceId: t.service_id,
    windowNo: t.called_window,
    code: t.ticket_code,
    number: formatNumber(t.prefix, t.queue_number),
    status: t.status,
    service: t.service_name,
    transactionType: t.transaction_type,
    clientName: t.client_name,
    isPriority: t.is_priority,
    department: t.department,
    rated: t.rating != null,
    position: waiting ? t.ahead + 1 : null,
    nowServing: t.now_serving ? formatNumber(t.prefix, t.now_serving) : null,
    estimatedWaitMinutes: estMinutes,
    estimatedTurnAt: waiting ? new Date(Date.now() + estMinutes * 60000).toISOString() : null,
    comeBackBy: waiting ? new Date(Date.now() + Math.max(estMinutes - 10, 0) * 60000).toISOString() : null,
    transferredTo: t.transferred_to,
    createdAt: t.created_at,
  };
}
