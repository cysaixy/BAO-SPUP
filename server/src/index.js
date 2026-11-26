import express from 'express';
import cors from 'cors';
import { servicesRouter } from './routes/services.js';
import { ticketsRouter } from './routes/tickets.js';
import { queueRouter } from './routes/queue.js';
import { authRouter } from './routes/auth.js';
import { staffRouter } from './routes/staff.js';

const app = express();
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json());

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/services', servicesRouter);
app.use('/api/tickets', ticketsRouter);
app.use('/api/queue', queueRouter);
app.use('/api/auth', authRouter);
app.use('/api/staff', staffRouter);

app.use((err, _req, res, _next) => {
  if (!err.expose) console.error(err);
  res.status(err.status || 500).json({ error: err.expose ? err.message : 'Server error' });
});

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => console.log(`BAO Queue API on http://localhost:${port}`));
