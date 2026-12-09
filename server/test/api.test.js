// API tests. Start the server first (npm run dev), then: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, letters, pool, setupFixture } from './helpers.js';

let fx;
const student = (n) => ({ clientType: 'student', clientName: `Test Student ${letters(n)}`, clientIdNo: `ZZTEST-${n}-${Date.now()}` });

before(async () => { fx = await setupFixture('Y'); });
after(async () => { await fx.cleanup(); await pool.end(); });

test('health check responds', async () => {
  const r = await api('/health');
  assert.equal(r.status, 200);
});

test('a client gets a numbered ticket with position and estimate', async () => {
  const r = await api('/tickets', { method: 'POST', body: { ...student(1), serviceId: fx.serviceId, transactionTypeId: fx.transactionTypeId } });
  assert.equal(r.status, 201);
  assert.match(r.data.number, /^Y-\d{3}$/);
  assert.equal(r.data.status, 'waiting');
  assert.ok(r.data.position >= 1);
  assert.equal(r.data.id, undefined, 'internal id must not be exposed');
});

test('one active ticket per person per service', async () => {
  const s = student(2);
  const first = await api('/tickets', { method: 'POST', body: { ...s, serviceId: fx.serviceId } });
  assert.equal(first.status, 201);
  const second = await api('/tickets', { method: 'POST', body: { ...s, serviceId: fx.serviceId } });
  assert.equal(second.status, 409);
});

test('input validation', async () => {
  const noName = await api('/tickets', { method: 'POST', body: { clientType: 'student', clientIdNo: 'X', serviceId: fx.serviceId } });
  assert.equal(noName.status, 400);
  const digitsInName = await api('/tickets', { method: 'POST', body: { clientType: 'student', clientName: '1111', clientIdNo: 'X', serviceId: fx.serviceId } });
  assert.equal(digitsInName.status, 400);
  const symbolsInName = await api('/tickets', { method: 'POST', body: { clientType: 'student', clientName: 'Juan <b>', clientIdNo: 'X', serviceId: fx.serviceId } });
  assert.equal(symbolsInName.status, 400);
  const badPhone = await api('/tickets', { method: 'POST', body: { clientType: 'visitor', clientName: 'V', contactNo: '123', serviceId: fx.serviceId } });
  assert.equal(badPhone.status, 400);
  const okPhone = await api('/tickets', { method: 'POST', body: { clientType: 'visitor', clientName: "Ma. Niño O'Neil-Peña", contactNo: '0917 123 4567', serviceId: fx.serviceId } });
  assert.equal(okPhone.status, 201);
});

test('staff pages need a login', async () => {
  assert.equal((await api('/staff/queue')).status, 401);
  assert.equal((await api('/admin/settings', { token: fx.staffToken })).status, 403, 'staff cannot open admin');
});

test('call next, recall, skip, put back, serve', async () => {
  const t = fx.staffToken;
  const c1 = await api('/staff/call-next', { method: 'POST', token: t });
  assert.equal(c1.status, 200);
  assert.ok(c1.data.current);
  assert.equal((await api('/staff/call-next', { method: 'POST', token: t })).status, 409, 'must finish current client first');
  assert.equal((await api(`/staff/tickets/${c1.data.current.id}`, { method: 'PATCH', token: t, body: { action: 'recall' } })).status, 200);
  assert.equal((await api(`/staff/tickets/${c1.data.current.id}`, { method: 'PATCH', token: t, body: { action: 'skip' } })).status, 200);
  assert.equal((await api(`/staff/tickets/${c1.data.current.id}`, { method: 'PATCH', token: t, body: { action: 'requeue' } })).status, 200);
  const c2 = await api('/staff/call-next', { method: 'POST', token: t });
  assert.equal((await api(`/staff/tickets/${c2.data.current.id}`, { method: 'PATCH', token: t, body: { action: 'serve' } })).status, 200);
  const q = await api('/staff/queue', { token: t });
  assert.equal(q.data.counts.served, 1);
  assert.ok(Number.isInteger(q.data.graceMinutes));
});

test('client can cancel, and get a calendar reminder', async () => {
  const r = await api('/tickets', { method: 'POST', body: { ...student(3), serviceId: fx.serviceId } });
  const ics = await api(`/tickets/${r.data.code}/calendar.ics`);
  assert.equal(ics.status, 200);
  assert.match(ics.data, /BEGIN:VCALENDAR[\s\S]*TRIGGER:-PT10M/);
  assert.equal((await api(`/tickets/${r.data.code}/cancel`, { method: 'POST' })).status, 200);
  assert.equal((await api(`/tickets/${r.data.code}`)).data.status, 'cancelled');
});

test('TV display shows numbers only, never names', async () => {
  const r = await api('/queue/now-serving');
  assert.equal(r.status, 200);
  assert.doesNotMatch(JSON.stringify(r.data), /Test Student/);
});

test('admin reports and settings', async () => {
  const rep = await api('/admin/reports', { token: fx.adminToken });
  assert.equal(rep.status, 200);
  const mine = rep.data.byService.find((s) => s.id === fx.serviceId);
  assert.ok(mine.total >= 4);
  assert.equal(mine.served, 1);

  const before = (await api('/admin/settings', { token: fx.adminToken })).data.grace_minutes;
  assert.equal((await api('/admin/settings', { method: 'PATCH', token: fx.adminToken, body: { graceMinutes: 7 } })).status, 200);
  assert.equal((await api('/queue/settings')).data.graceMinutes, 7);
  await api('/admin/settings', { method: 'PATCH', token: fx.adminToken, body: { graceMinutes: before } });
  assert.equal((await api('/admin/settings', { method: 'PATCH', token: fx.adminToken, body: { graceMinutes: -1 } })).status, 400);
});
