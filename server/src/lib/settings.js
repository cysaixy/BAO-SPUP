import { pool } from '../db/pool.js';

let cache = null;
let cachedAt = 0;

/** Office settings (grace period, alert threshold…), cached for 30 seconds. */
export async function getSettings() {
  if (cache && Date.now() - cachedAt < 30_000) return cache;
  const { rows } = await pool.query('SELECT * FROM settings WHERE id = 1');
  cache = rows[0];
  cachedAt = Date.now();
  return cache;
}

export function clearSettingsCache() {
  cache = null;
}
