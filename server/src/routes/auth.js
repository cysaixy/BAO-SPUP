import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db/pool.js';
import { signToken } from '../lib/auth.js';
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
  res.json({
    token: signToken(user),
    user: { name: user.full_name, role: user.role, serviceId: user.service_id, serviceName: user.service_name, windowNo: user.window_no },
  });
});
