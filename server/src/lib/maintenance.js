import { pool } from '../db/pool.js';

/**
 * Daily housekeeping (RA 10173 data minimisation):
 *  - removes names, IDs and phone numbers from tickets older than the retention period
 *    (the counts stay, so reports still work)
 *  - removes push subscriptions of tickets from previous days
 *  - closes tickets left waiting/called from previous days
 */
export async function runMaintenance() {
  const { rows: [s] } = await pool.query('SELECT data_retention_days FROM settings WHERE id = 1');
  const days = s?.data_retention_days ?? 30;
  const anon = await pool.query(
    `UPDATE tickets SET client_name = '(removed)', client_id_no = NULL, contact_no = NULL, feedback = NULL, anonymized = TRUE
     WHERE NOT anonymized AND queue_date < CURRENT_DATE - $1::int`, [days]);
  await pool.query(
    `DELETE FROM push_subscriptions WHERE ticket_id IN (SELECT id FROM tickets WHERE queue_date < CURRENT_DATE)`);
  const closed = await pool.query(
    `UPDATE tickets SET status = 'cancelled' WHERE queue_date < CURRENT_DATE AND status IN ('waiting','called')`);
  // Windows left on break or closed yesterday start the day open
  await pool.query(`UPDATE users SET window_status = 'open', status_changed_at = now()
     WHERE window_status <> 'open' AND status_changed_at < CURRENT_DATE`);
  if (anon.rowCount || closed.rowCount) {
    console.log(`Maintenance: anonymised ${anon.rowCount} old ticket(s), closed ${closed.rowCount} leftover ticket(s).`);
  }
}

export function startMaintenance() {
  const run = () => runMaintenance().catch((err) => console.error('Maintenance failed:', err.message));
  setTimeout(run, 5_000);
  setInterval(run, 6 * 60 * 60_000).unref(); // every 6 hours
}
