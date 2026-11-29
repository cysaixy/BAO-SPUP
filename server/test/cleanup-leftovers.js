// Removes temporary test services/accounts left behind by an interrupted test run.
// Only touches rows created by test/helpers.js (names starting with "Test zz_test_" / usernames "zz_test_").
import { pool } from '../src/db/pool.js';

const { rows } = await pool.query(`SELECT id, name FROM services WHERE name LIKE 'Test zz\\_test\\_%'`);
for (const s of rows) {
  await pool.query(`UPDATE tickets SET transferred_from_id = NULL WHERE service_id = $1 OR transferred_from_id IN (SELECT id FROM tickets WHERE service_id = $1)`, [s.id]);
  await pool.query('DELETE FROM tickets WHERE service_id = $1', [s.id]);
  await pool.query('DELETE FROM daily_counters WHERE service_id = $1', [s.id]);
  await pool.query('DELETE FROM transaction_types WHERE service_id = $1', [s.id]);
  await pool.query('UPDATE users SET service_id = NULL WHERE service_id = $1', [s.id]);
  await pool.query('DELETE FROM services WHERE id = $1', [s.id]);
}
const u = await pool.query(`DELETE FROM users WHERE username LIKE 'zz\\_test\\_%'`);
console.log(`Removed ${rows.length} leftover test service(s) and ${u.rowCount} test account(s).`);
await pool.end();
