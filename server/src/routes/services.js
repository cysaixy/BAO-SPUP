import { Router } from 'express';
import { pool } from '../db/pool.js';

export const servicesRouter = Router();

// GET /api/services — public services with their transaction types
servicesRouter.get('/', async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT s.id, s.name, s.prefix, s.description, s.cutoff_time, s.ask_department,
           COALESCE(json_agg(json_build_object('id', t.id, 'name', t.name) ORDER BY t.id)
                    FILTER (WHERE t.id IS NOT NULL), '[]') AS transaction_types
    FROM services s
    LEFT JOIN transaction_types t ON t.service_id = s.id AND t.is_active
    WHERE s.is_active AND s.public_kiosk
    GROUP BY s.id ORDER BY s.id`);
  res.json(rows);
});
