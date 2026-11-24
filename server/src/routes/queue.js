import { Router } from 'express';
import { pool } from '../db/pool.js';
import { formatNumber } from '../lib/queue.js';

export const queueRouter = Router();

// GET /api/queue/now-serving — current and next 3 numbers per service (numbers only, no names)
queueRouter.get('/now-serving', async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT s.id, s.name, s.prefix,
      (SELECT c.queue_number FROM tickets c
         WHERE c.service_id = s.id AND c.queue_date = CURRENT_DATE AND c.status IN ('called','served')
         ORDER BY c.called_at DESC NULLS LAST LIMIT 1) AS now_serving,
      (SELECT COALESCE(array_agg(n.queue_number), '{}') FROM (
         SELECT queue_number FROM tickets
         WHERE service_id = s.id AND queue_date = CURRENT_DATE AND status = 'waiting'
         ORDER BY sort_time, id LIMIT 3) n) AS next_up
    FROM services s WHERE s.is_active ORDER BY s.id`);
  res.json(rows.map((r) => ({
    serviceId: r.id,
    service: r.name,
    nowServing: r.now_serving ? formatNumber(r.prefix, r.now_serving) : null,
    next: r.next_up.map((n) => formatNumber(r.prefix, n)),
  })));
});
