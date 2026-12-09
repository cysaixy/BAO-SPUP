import { Router } from 'express';
import { pool } from '../db/pool.js';
import { createTicket, getTicketStatus, httpError } from '../lib/queue.js';
import { pushPublicKey } from '../lib/push.js';
import { queueChanged } from '../lib/realtime.js';
import { getSettings } from '../lib/settings.js';

export const ticketsRouter = Router();

const CLIENT_TYPES = ['student', 'employee', 'visitor'];
const clean = (v, max = 100) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const publicView = ({ id, ...rest }) => rest;

// Client names: letters (ñ and accents included), spaces and . - ' as in "Ma. Cruz-O'Neil"; at least one letter.
// Same rule as the client's nameOnly() in client/src/inputs.js.
const NAME_RE = /^[\p{L}\p{M} .'’-]*\p{L}[\p{L}\p{M} .'’-]*$/u;
export function checkName(name) {
  if (!name) throw httpError(400, 'Name is required');
  if (!NAME_RE.test(name)) throw httpError(400, 'Name can only have letters, with no numbers or symbols');
}

// POST /api/tickets — create a ticket (opened from the fixed QR poster)
ticketsRouter.post('/', async (req, res) => {
  const b = req.body ?? {};
  const clientType = clean(b.clientType);
  const clientName = clean(b.clientName);
  const clientIdNo = clean(b.clientIdNo, 30);
  const contactNo = clean(b.contactNo, 20);
  const serviceId = Number(b.serviceId);
  const transactionTypeId = b.transactionTypeId ? Number(b.transactionTypeId) : null;

  if (!CLIENT_TYPES.includes(clientType)) throw httpError(400, 'Choose student, employee or visitor');
  if (!Number.isInteger(serviceId)) throw httpError(400, 'Choose a service');
  checkName(clientName);
  if (clientType !== 'visitor' && !clientIdNo) throw httpError(400, 'ID number is required');
  if (clientType === 'visitor' && !/^(\+63|0)9\d{9}$/.test(contactNo.replace(/[\s-]/g, ''))) {
    throw httpError(400, 'Enter a valid mobile number (09XXXXXXXXX)');
  }

  const settings = await getSettings();
  const department = await checkDepartment(serviceId, clean(b.department, 120), settings);
  const code = await createTicket({
    serviceId, transactionTypeId, clientType, clientName, contactNo, department,
    clientIdNo: clientType === 'visitor' ? null : clientIdNo,
    // Priority lane only when the office has turned it on (Admin -> Office settings)
    isPriority: settings.priority_enabled && b.isPriority === true,
  });
  queueChanged(serviceId);
  res.status(201).json(publicView(await getTicketStatus(code)));
});

/** Services that ask for a department (Assessment) need one from the office's list; others ignore it. */
export async function checkDepartment(serviceId, department, settings) {
  const { rows } = await pool.query('SELECT ask_department FROM services WHERE id = $1', [serviceId]);
  if (!rows[0]?.ask_department) return null;
  if (!department) throw httpError(400, 'Choose your department');
  if (!settings.departments.includes(department)) throw httpError(400, 'Choose a department from the list');
  return department;
}

// POST /api/tickets/:code/feedback — { rating: 1-5, comment? } once, after being served
ticketsRouter.post('/:code/feedback', async (req, res) => {
  const rating = Number(req.body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw httpError(400, 'Choose 1 to 5 stars');
  const comment = clean(req.body?.comment, 300) || null;
  const { rowCount } = await pool.query(
    `UPDATE tickets SET rating = $2, feedback = $3, rated_at = now()
     WHERE ticket_code = $1 AND status = 'served' AND rating IS NULL`, [req.params.code, rating, comment]);
  if (!rowCount) throw httpError(409, 'Feedback can be given once, after you are served');
  res.status(201).json({ ok: true });
});

// GET /api/tickets/push-key — public key the phone needs to subscribe to alerts
ticketsRouter.get('/push-key', (_req, res) => res.json({ key: pushPublicKey() }));

// GET /api/tickets/:code — status, position, estimated wait
ticketsRouter.get('/:code', async (req, res) => {
  const ticket = await getTicketStatus(req.params.code);
  if (!ticket) throw httpError(404, 'Ticket not found');
  res.json(publicView(ticket));
});

// POST /api/tickets/:code/cancel — the client gives up their number
ticketsRouter.post('/:code/cancel', async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE tickets SET status = 'cancelled' WHERE ticket_code = $1 AND status = 'waiting' RETURNING service_id`,
    [req.params.code]);
  if (!rows[0]) throw httpError(409, 'This ticket can no longer be cancelled');
  await pool.query('DELETE FROM push_subscriptions WHERE ticket_id = (SELECT id FROM tickets WHERE ticket_code = $1)', [req.params.code]);
  queueChanged(rows[0].service_id);
  res.json({ ok: true });
});

// POST /api/tickets/:code/push — save this phone's push subscription { endpoint, keys: { p256dh, auth } }
ticketsRouter.post('/:code/push', async (req, res) => {
  const sub = req.body ?? {};
  if (typeof sub.endpoint !== 'string' || !/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) {
    throw httpError(400, 'Invalid push subscription');
  }
  const { rows } = await pool.query(
    `SELECT id FROM tickets WHERE ticket_code = $1 AND status IN ('waiting','called')`, [req.params.code]);
  if (!rows[0]) throw httpError(404, 'Ticket not active');
  await pool.query(
    `INSERT INTO push_subscriptions (ticket_id, endpoint, keys) VALUES ($1, $2, $3)
     ON CONFLICT (ticket_id, endpoint) DO UPDATE SET keys = EXCLUDED.keys`,
    [rows[0].id, sub.endpoint, { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) }]);
  res.status(201).json({ ok: true });
});

// GET /api/tickets/:code/calendar.ics — reminder 10 minutes before the estimated turn
ticketsRouter.get('/:code/calendar.ics', async (req, res) => {
  const t = await getTicketStatus(req.params.code);
  if (!t) throw httpError(404, 'Ticket not found');
  if (t.status !== 'waiting') throw httpError(409, 'This ticket is no longer waiting');
  const start = new Date(t.estimatedTurnAt);
  const end = new Date(start.getTime() + 15 * 60000);
  const fmt = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const link = `${process.env.CLIENT_ORIGIN || ''}/t/${t.code}`;
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BAO Queue//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${t.code}@bao-queue`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:BAO queue: ${t.number} (${t.service})`,
    `DESCRIPTION:Estimated turn for ${t.number}. Check your live position: ${link}`,
    'LOCATION:Business Affairs Office',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT10M', `DESCRIPTION:Go to the BAO soon: ${t.number}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="bao-${t.number}.ics"`);
  res.send(ics);
});
