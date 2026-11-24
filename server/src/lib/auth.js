import jwt from 'jsonwebtoken';
import { httpError } from './queue.js';

const secret = () => {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set in server/.env');
  return process.env.JWT_SECRET;
};

export const signToken = (user) =>
  jwt.sign({ id: user.id, role: user.role, serviceId: user.service_id, windowNo: user.window_no, name: user.full_name },
    secret(), { expiresIn: '12h' });

/** Requires a valid staff/admin token; puts it on req.user. */
export function requireAuth(...roles) {
  return (req, _res, next) => {
    const token = req.headers.authorization?.replace(/^Bearer /, '');
    if (!token) throw httpError(401, 'Please log in');
    try {
      req.user = jwt.verify(token, secret());
    } catch {
      throw httpError(401, 'Session expired, please log in again');
    }
    if (roles.length && !roles.includes(req.user.role)) throw httpError(403, 'Not allowed');
    next();
  };
}
