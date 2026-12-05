import { Server } from 'socket.io';
import { pool } from '../db/pool.js';
import { formatNumber } from './queue.js';
import { pushToTicket } from './push.js';
import { getSettings } from './settings.js';

let io = null;

/**
 * Rooms:
 *   display          — TV screens (all services)
 *   service:<id>     — staff dashboards and ticket pages of that service
 *   ticket:<code>    — one client's ticket page
 */
export function initRealtime(httpServer, origin) {
  io = new Server(httpServer, { cors: { origin } });
  io.on('connection', (socket) => {
    socket.on('watch', ({ serviceId, ticketCode, display } = {}) => {
      if (display) socket.join('display');
      if (Number.isInteger(Number(serviceId))) socket.join(`service:${Number(serviceId)}`);
      if (typeof ticketCode === 'string' && ticketCode.length <= 20) socket.join(`ticket:${ticketCode}`);
    });
  });
}

const emit = (room, event, data) => io?.to(room).emit(event, data);

/**
 * Call after anything changes a service's queue: refresh screens, then alert clients who are now near.
 * Bursts (e.g. 50 people taking numbers within a second) are combined into one update per service.
 * `byUserId`: the staff member who made the change. The update lists who caused it (`by`, null for clients
 * and the system), so a dashboard that already got the new queue in its own reply doesn't load it again.
 */
const pending = new Map();
export function queueChanged(serviceId, byUserId = null) {
  const waiting = pending.get(serviceId);
  if (waiting) {
    waiting.by.add(byUserId);
    return waiting.promise;
  }
  const by = new Set([byUserId]);
  const promise = new Promise((resolve) => {
    setTimeout(() => {
      pending.delete(serviceId);
      flushQueueChanged(serviceId, [...by]).finally(resolve);
    }, 250);
  });
  pending.set(serviceId, { promise, by });
  return promise;
}

async function flushQueueChanged(serviceId, by) {
  emit(`service:${serviceId}`, 'queue:updated', { serviceId, by });
  emit('display', 'queue:updated', { serviceId, by });
  try {
    await alertNearTickets(serviceId);
  } catch (err) {
    console.error('Near alerts failed:', err.message);
  }
}

/** Tell one client it's their turn (screen + push). */
export async function ticketCalled(ticketId) {
  try {
    await notifyCalled(ticketId);
  } catch (err) {
    console.error('Called alert failed:', err.message);
  }
}

async function notifyCalled(ticketId) {
  const { rows } = await pool.query(
    `SELECT t.ticket_code, t.queue_number, t.window_no, s.prefix, s.name
     FROM tickets t JOIN services s ON s.id = t.service_id WHERE t.id = $1`, [ticketId]);
  const t = rows[0];
  if (!t) return;
  const number = formatNumber(t.prefix, t.queue_number);
  const where = t.window_no ? `Window ${t.window_no}` : t.name;
  emit(`ticket:${t.ticket_code}`, 'ticket:called', { number, windowNo: t.window_no });
  emit('display', 'ticket:called', { number, windowNo: t.window_no, service: t.name });
  await pushToTicket(ticketId, {
    title: `It's your turn: ${number}`,
    body: `Please go to the BAO, ${where}, now.`,
    url: `/t/${t.ticket_code}`,
    tag: `called-${t.ticket_code}`,
  });
}

export function ticketTransferred(oldCode, newCode) {
  emit(`ticket:${oldCode}`, 'ticket:transferred', { newCode });
}

/** Push "you're near" once to each waiting ticket within the alert threshold. */
async function alertNearTickets(serviceId) {
  const { alert_threshold: threshold } = await getSettings();
  const { rows } = await pool.query(
    `WITH ordered AS (
       SELECT t.id, t.ticket_code, t.queue_number, t.near_notified_at,
              row_number() OVER (ORDER BY t.is_priority DESC, t.sort_time, t.id) AS pos
       FROM tickets t
       WHERE t.service_id = $1 AND t.queue_date = CURRENT_DATE AND t.status = 'waiting')
     SELECT o.*, s.prefix FROM ordered o JOIN services s ON s.id = $1
     WHERE o.pos <= $2 AND o.near_notified_at IS NULL`, [serviceId, threshold]);
  for (const t of rows) {
    await pool.query('UPDATE tickets SET near_notified_at = now() WHERE id = $1', [t.id]);
    const number = formatNumber(t.prefix, t.queue_number);
    const ahead = Number(t.pos) - 1;
    emit(`ticket:${t.ticket_code}`, 'ticket:near', { position: Number(t.pos) });
    await pushToTicket(t.id, {
      title: `${number}: your turn is near`,
      body: ahead === 0 ? 'You are next. Please go to the BAO now.' : `${ahead} ${ahead === 1 ? 'person is' : 'people are'} ahead of you. Please head to the BAO.`,
      url: `/t/${t.ticket_code}`,
      tag: `near-${t.ticket_code}`,
    });
  }
}
