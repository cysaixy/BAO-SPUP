// Usage: npm run user:create -- <username> <password> <staff|admin> "<Full Name>" [servicePrefix] [windowNo]
// Example: npm run user:create -- cashier1 Pass1234 staff "Ana Cruz" C 1
import bcrypt from 'bcryptjs';
import { pool } from './pool.js';

const [username, password, role, fullName, prefix, windowNo] = process.argv.slice(2);
if (!username || !password || !['staff', 'admin'].includes(role) || !fullName) {
  console.log('Usage: npm run user:create -- <username> <password> <staff|admin> "<Full Name>" [servicePrefix A|C|R|P] [windowNo]');
  process.exit(1);
}
if (role === 'staff' && !prefix) {
  console.log('Staff need a service prefix (A, C, R or P).');
  process.exit(1);
}

let serviceId = null;
if (prefix) {
  const { rows } = await pool.query('SELECT id FROM services WHERE prefix = $1', [prefix.toUpperCase()]);
  if (!rows[0]) { console.log(`No service with prefix ${prefix}`); process.exit(1); }
  serviceId = rows[0].id;
}

await pool.query(
  `INSERT INTO users (full_name, username, password_hash, role, service_id, window_no)
   VALUES ($1,$2,$3,$4,$5,$6)
   ON CONFLICT (username) DO UPDATE SET full_name = EXCLUDED.full_name, password_hash = EXCLUDED.password_hash,
     role = EXCLUDED.role, service_id = EXCLUDED.service_id, window_no = EXCLUDED.window_no`,
  [fullName, username.toLowerCase(), await bcrypt.hash(password, 10), role, serviceId, windowNo ? Number(windowNo) : null],
);
console.log(`Saved ${role} "${username}".`);
await pool.end();
