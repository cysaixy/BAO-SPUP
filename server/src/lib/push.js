import * as webpush from 'web-push';
import { pool } from '../db/pool.js';

const enabled = Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
if (enabled) {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:admin@example.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  );
} else {
  console.warn('Push alerts are off: VAPID keys are not set in server/.env (run npm run push:keys).');
}

export const pushPublicKey = () => (enabled ? process.env.VAPID_PUBLIC_KEY : null);

/** Sends a notification to every phone subscribed to this ticket. Dead subscriptions are removed. */
export async function pushToTicket(ticketId, { title, body, url, tag }) {
  if (!enabled) return;
  const { rows } = await pool.query('SELECT id, endpoint, keys FROM push_subscriptions WHERE ticket_id = $1', [ticketId]);
  await Promise.all(rows.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify({ title, body, url, tag }), { TTL: 600 });
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) {
        await pool.query('DELETE FROM push_subscriptions WHERE id = $1', [s.id]);
      } else {
        console.error('Push failed:', err.statusCode ?? err.message);
      }
    }
  }));
}
