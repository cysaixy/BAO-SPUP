import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db/pool.js';
import { requireAuth, signToken } from '../lib/auth.js';
import { httpError } from '../lib/queue.js';

export const authRouter = Router();

// POST /api/auth/login
authRouter.post('/login', async (req, res) => {
  const { username, password } = req.body ?? {};
  if (!username || !password) throw httpError(400, 'Enter username and password');
  const { rows } = await pool.query(
    `SELECT u.*, s.name AS service_name FROM users u LEFT JOIN services s ON s.id = u.service_id WHERE u.username = $1`,
    [String(username).trim().toLowerCase()],
  );
  const user = rows[0];
  if (!user || !(await bcrypt.compare(String(password), user.password_hash))) {
    throw httpError(401, 'Wrong username or password');
  }
  if (user.is_active === false) throw httpError(403, 'This account is disabled. Please contact the administrator.');
  // Logging in opens the window
  await pool.query(`UPDATE users SET window_status = 'open', status_changed_at = now() WHERE id = $1`, [user.id]);
  res.json({
    token: signToken(user),
    user: { id: user.id, name: user.full_name, role: user.role, serviceId: user.service_id, serviceName: user.service_name, windowNo: user.window_no },
  });
});

// POST /api/auth/password — staff/admin change their own password { currentPassword, newPassword }
authRouter.post('/password', requireAuth('staff', 'admin'), async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof newPassword !== 'string' || newPassword.length < 8) throw httpError(400, 'New password must be at least 8 characters');
  if (newPassword === currentPassword) throw httpError(400, 'Choose a password different from the current one');
  const { rows } = await pool.query('SELECT password_hash FROM users WHERE id = $1 AND is_active', [req.user.id]);
  if (!rows[0] || !(await bcrypt.compare(String(currentPassword ?? ''), rows[0].password_hash))) {
    throw httpError(400, 'Current password is wrong');
  }
  await pool.query('UPDATE users SET password_hash = $2 WHERE id = $1', [req.user.id, await bcrypt.hash(newPassword, 10)]);
  res.json({ ok: true });
});
