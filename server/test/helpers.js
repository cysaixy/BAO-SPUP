// Test fixtures: a temporary service and temporary accounts, removed afterwards,
// so tests never touch the real Assessment/Cashiering/... queues.
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { pool } from '../src/db/pool.js';

export const BASE = process.env.TEST_API_URL || `http://localhost:${process.env.PORT || 4000}/api`;
export { pool };

/** 12 → "BC": client names may only have letters, so numbered test clients spell their number in letters. */
export const letters = (n) => String(n).replace(/\d/g, (d) => 'ABCDEFGHIJ'[d]);

export async function api(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

/** Creates a temporary service + staff + admin; returns ids, tokens and a cleanup function. */
export async function setupFixture(prefix = 'Y') {
  const tag = `zz_test_${randomBytes(3).toString('hex')}`;
  const password = randomBytes(9).toString('base64url');
  const { rows: [svc] } = await pool.query(
    `INSERT INTO services (name, prefix, description, avg_service_minutes, public_kiosk)
     VALUES ($1, $2, 'temporary test service', 2, FALSE) RETURNING id`, [`Test ${tag}`, prefix]);
  const { rows: [tt] } = await pool.query(
    `INSERT INTO transaction_types (service_id, name) VALUES ($1, 'Test transaction') RETURNING id`, [svc.id]);
  const hash = await bcrypt.hash(password, 4);
  await pool.query(
    `INSERT INTO users (full_name, username, password_hash, role, service_id, window_no) VALUES
     ('Test Staff', $1, $3, 'staff', $4, 9), ('Test Admin', $2, $3, 'admin', NULL, NULL)`,
    [`${tag}_staff`, `${tag}_admin`, hash, svc.id]);

  const login = async (username) => (await api('/auth/login', { method: 'POST', body: { username, password } })).data.token;
  const fixture = {
    serviceId: svc.id,
    transactionTypeId: tt.id,
    staffUsername: `${tag}_staff`,
    password,
    login,
    staffToken: await login(`${tag}_staff`),
    adminToken: await login(`${tag}_admin`),
    async cleanup() {
      await pool.query(`UPDATE tickets SET transferred_from_id = NULL WHERE service_id = $1 OR transferred_from_id IN (SELECT id FROM tickets WHERE service_id = $1)`, [svc.id]);
      await pool.query('DELETE FROM tickets WHERE service_id = $1', [svc.id]);
      await pool.query(`DELETE FROM users WHERE username LIKE $1`, [`${tag}_%`]);
      await pool.query('DELETE FROM daily_counters WHERE service_id = $1', [svc.id]);
      await pool.query('DELETE FROM transaction_types WHERE service_id = $1', [svc.id]);
      await pool.query('DELETE FROM services WHERE id = $1', [svc.id]);
    },
  };
  return fixture;
}
