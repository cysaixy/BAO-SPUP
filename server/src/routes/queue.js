import { Router } from 'express';
import { pool } from '../db/pool.js';
import { formatNumber } from '../lib/queue.js';
import { getSettings } from '../lib/settings.js';

export const queueRouter = Router();

// GET /api/queue/now-serving — for the TV display: numbers only, never names (RA 10173)
queueRouter.get('/now-serving', async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT s.id, s.name, s.prefix,
      (SELECT COALESCE(json_agg(json_build_object('n', c.queue_number, 'w', c.window_no) ORDER BY c.called_at DESC), '[]')
         FROM tickets c
         WHERE c.service_id = s.id AND c.queue_date = CURRENT_DATE AND c.status = 'called') AS called,
      (SELECT c.queue_number FROM tickets c
         WHERE c.service_id = s.id AND c.queue_date = CURRENT_DATE AND c.status IN ('called','served')
         ORDER BY c.called_at DESC NULLS LAST LIMIT 1) AS last_called,
      (SELECT COALESCE(array_agg(n.queue_number), '{}') FROM (
         SELECT queue_number FROM tickets
         WHERE service_id = s.id AND queue_date = CURRENT_DATE AND status = 'waiting'
         ORDER BY is_priority DESC, sort_time, id LIMIT 3) n) AS next_up,
      (SELECT COALESCE(array_agg(u.window_no ORDER BY u.window_no), '{}') FROM users u
         WHERE u.service_id = s.id AND u.is_active AND u.window_status = 'break' AND u.window_no IS NOT NULL) AS on_break,
      (SELECT count(*)::int FROM tickets
         WHERE service_id = s.id AND queue_date = CURRENT_DATE AND status = 'waiting') AS waiting
    FROM services s WHERE s.is_active ORDER BY s.id`);
  const settings = await getSettings();
  res.json({
    notice: settings.display_notice,
    services: rows.map((r) => ({
      serviceId: r.id,
      service: r.name,
      prefix: r.prefix,
      nowServing: r.last_called ? formatNumber(r.prefix, r.last_called) : null,
      atWindows: r.called.map((c) => ({ number: formatNumber(r.prefix, c.n), windowNo: c.w })),
      next: r.next_up.map((n) => formatNumber(r.prefix, n)),
      waiting: r.waiting,
      windowsOnBreak: r.on_break,
    })),
  });
});

// GET /api/queue/settings — public office rules the screens need
queueRouter.get('/settings', async (_req, res) => {
  const s = await getSettings();
  res.json({
    graceMinutes: s.grace_minutes, alertThreshold: s.alert_threshold,
    priorityEnabled: s.priority_enabled, departments: s.departments,
  });
});
