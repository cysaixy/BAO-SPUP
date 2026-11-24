import { Router } from 'express';
import { createTicket, getTicketStatus, httpError } from '../lib/queue.js';

export const ticketsRouter = Router();

const CLIENT_TYPES = ['student', 'employee', 'visitor'];
const clean = (v, max = 100) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// POST /api/tickets — create a ticket. (QR token check comes in Sprint 4.)
ticketsRouter.post('/', async (req, res) => {
  const b = req.body ?? {};
  const clientType = clean(b.clientType);
  const clientName = clean(b.clientName);
  const clientIdNo = clean(b.clientIdNo, 30);
  const contactNo = clean(b.contactNo, 20);
  const serviceId = Number(b.serviceId);
  const transactionTypeId = b.transactionTypeId ? Number(b.transactionTypeId) : null;

  if (!CLIENT_TYPES.includes(clientType)) throw httpError(400, 'Choose student, employee or visitor');
  if (!Number.isInteger(serviceId)) throw httpError(400, 'Choose a service');
  if (!clientName) throw httpError(400, 'Name is required');
  if (clientType !== 'visitor' && !clientIdNo) throw httpError(400, 'ID number is required');
  if (clientType === 'visitor' && !contactNo) throw httpError(400, 'Contact number is required');

  const code = await createTicket({
    serviceId, transactionTypeId, clientType, clientName, contactNo,
    clientIdNo: clientType === 'visitor' ? null : clientIdNo,
  });
  res.status(201).json(await getTicketStatus(code));
});

// GET /api/tickets/:code — status, position, estimated wait
ticketsRouter.get('/:code', async (req, res) => {
  const ticket = await getTicketStatus(req.params.code);
  if (!ticket) throw httpError(404, 'Ticket not found');
  res.json(ticket);
});
