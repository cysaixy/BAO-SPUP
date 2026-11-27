import { httpError } from './queue.js';

/** Small in-memory rate limiter (one server instance is enough for the BAO). */
export function rateLimit({ windowMs, max, message }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [key, v] of hits) if (v.reset < now) hits.delete(key);
  }, windowMs).unref();

  return (req, _res, next) => {
    if (process.env.DISABLE_RATE_LIMIT === '1') return next();
    const key = req.ip;
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.reset < now) {
      hits.set(key, { count: 1, reset: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) throw httpError(429, message);
    next();
  };
}
