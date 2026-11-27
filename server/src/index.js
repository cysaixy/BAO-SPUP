import { createServer } from 'node:http';
import express from 'express';
import cors from 'cors';
import { servicesRouter } from './routes/services.js';
import { ticketsRouter } from './routes/tickets.js';
import { queueRouter } from './routes/queue.js';
import { authRouter } from './routes/auth.js';
import { staffRouter } from './routes/staff.js';
import { adminRouter } from './routes/admin.js';
import { initRealtime } from './lib/realtime.js';
import { rateLimit } from './lib/rate-limit.js';
import { startMaintenance } from './lib/maintenance.js';

const origin = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim());

const app = express();
app.set('trust proxy', 1); // behind Render/Vercel proxies: use the real client IP for rate limiting
app.use(cors({ origin }));
app.use(express.json({ limit: '20kb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60_000, max: 20, message: 'Too many login attempts. Try again in 15 minutes.' }));
// High limit on purpose: on campus Wi-Fi many phones share one public IP. This only stops floods/scripts.
app.post('/api/tickets', rateLimit({ windowMs: 10 * 60_000, max: 300, message: 'Too many tickets from this network. Please wait a few minutes.' }));
app.use('/api/services', servicesRouter);
app.use('/api/tickets', ticketsRouter);
app.use('/api/queue', queueRouter);
app.use('/api/auth', authRouter);
app.use('/api/staff', staffRouter);
app.use('/api/admin', adminRouter);

app.use((err, _req, res, _next) => {
  if (!err.expose) console.error(err);
  if (res.headersSent) return;
  res.status(err.status || 500).json({ error: err.expose ? err.message : 'Server error' });
});

const server = createServer(app);
initRealtime(server, origin);
startMaintenance();

const port = Number(process.env.PORT) || 4000;
server.listen(port, () => console.log(`BAO Queue API on http://localhost:${port}`));
