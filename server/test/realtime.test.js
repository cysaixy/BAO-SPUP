// Live updates: the TV, the staff screen and the client's phone hear about changes instantly.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import { api, BASE, pool, setupFixture } from './helpers.js';

let fx;
let sockets = [];
const connect = (watch) => new Promise((resolve, reject) => {
  const s = io(BASE.replace(/\/api$/, ''), { transports: ['websocket'] });
  sockets.push(s);
  s.on('connect', () => { s.emit('watch', watch); setTimeout(() => resolve(s), 150); });
  s.on('connect_error', reject);
});
const waitFor = (socket, event, ms = 4000) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error(`no ${event} within ${ms} ms`)), ms);
  socket.once(event, (data) => { clearTimeout(t); resolve(data); });
});

before(async () => { fx = await setupFixture('X'); });
after(async () => { sockets.forEach((s) => s.close()); await fx.cleanup(); await pool.end(); });

test('new ticket updates the staff screen and the TV', async () => {
  const staff = await connect({ serviceId: fx.serviceId });
  const tv = await connect({ display: true });
  const gotStaff = waitFor(staff, 'queue:updated');
  const gotTv = waitFor(tv, 'queue:updated');
  const t0 = Date.now();
  await api('/tickets', { method: 'POST', body: { clientType: 'student', clientName: 'Live One', clientIdNo: `LIVE-1-${Date.now()}`, serviceId: fx.serviceId } });
  await Promise.all([gotStaff, gotTv]);
  assert.ok(Date.now() - t0 < 2000, 'updates must arrive within 2 seconds (non-functional requirement)');
});

test('calling a number tells that client and the TV', async () => {
  const r = await api('/tickets', { method: 'POST', body: { clientType: 'student', clientName: 'Live Two', clientIdNo: `LIVE-2-${Date.now()}`, serviceId: fx.serviceId } });
  const phone = await connect({ ticketCode: r.data.code });
  const tv = await connect({ display: true });
  const tvCall = waitFor(tv, 'ticket:called');
  // Serve the first client, then call the next one (Live Two)
  const first = await api('/staff/call-next', { method: 'POST', token: fx.staffToken });
  await api(`/staff/tickets/${first.data.current.id}`, { method: 'PATCH', token: fx.staffToken, body: { action: 'serve' } });
  await tvCall; // first call reached the TV
  const phoneCall = waitFor(phone, 'ticket:called');
  const second = await api('/staff/call-next', { method: 'POST', token: fx.staffToken });
  assert.equal(second.data.current.code, r.data.code);
  const called = await phoneCall;
  assert.equal(called.number, second.data.current.number);
  assert.equal(called.windowNo, 9);
});

test('a transfer to the same service is refused', async () => {
  const r = await api('/staff/tickets/0/transfer', { method: 'POST', token: fx.staffToken, body: { toServiceId: fx.serviceId } });
  assert.equal(r.status, 400, 'cannot transfer to the same service');
});
