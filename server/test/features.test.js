// v0.4 features: priority lane, department (Assessment), window break status, change password, feedback.
// Each group uses its own temporary service so queue order is predictable.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, letters, pool, setupFixture } from './helpers.js';

let pr, dp, ot;
let savedSettings;
const person = (n) => ({ clientType: 'student', clientName: `Feature ${letters(n)}`, clientIdNo: `ZZFEAT-${n}-${Date.now()}` });
const take = (fx, body) => api('/tickets', { method: 'POST', body: { ...body, serviceId: fx.serviceId } });

before(async () => {
  [pr, dp, ot] = await Promise.all([setupFixture('W'), setupFixture('V'), setupFixture('U')]);
  savedSettings = (await api('/admin/settings', { token: pr.adminToken })).data;
});

after(async () => {
  // Put the office settings back the way they were
  await api('/admin/settings', { method: 'PATCH', token: pr.adminToken, body: { priorityEnabled: savedSettings.priority_enabled } });
  await Promise.all([pr.cleanup(), dp.cleanup(), ot.cleanup()]);
  await pool.end();
});

test('priority lane is ignored while the office has it turned off', async () => {
  await api('/admin/settings', { method: 'PATCH', token: pr.adminToken, body: { priorityEnabled: false } });
  const r = await take(pr, { ...person('off'), isPriority: true });
  assert.equal(r.status, 201);
  assert.equal(r.data.isPriority, false);
  await api(`/tickets/${r.data.code}/cancel`, { method: 'POST' });
});

test('priority clients are served before the regular line, and staff can undo it', async () => {
  await api('/admin/settings', { method: 'PATCH', token: pr.adminToken, body: { priorityEnabled: true } });
  const a = await take(pr, person('reg-a'));
  const b = await take(pr, person('reg-b'));
  const p = await take(pr, { ...person('senior'), isPriority: true });
  assert.equal(p.data.isPriority, true);
  assert.equal(p.data.position, 1, 'priority client goes to the front');
  assert.equal((await api(`/tickets/${a.data.code}`)).data.position, 2);

  const q = (await api('/staff/queue', { token: pr.staffToken })).data;
  assert.deepEqual(q.waiting.map((t) => t.code), [p.data.code, a.data.code, b.data.code]);

  // Staff move the "senior" back to the regular line (no ID shown)
  const pid = q.waiting[0].id;
  const undo = await api(`/staff/tickets/${pid}`, { method: 'PATCH', token: pr.staffToken, body: { action: 'priority', value: false } });
  assert.equal(undo.status, 200);
  assert.equal((await api(`/tickets/${p.data.code}`)).data.position, 3);

  // ...and make B priority: B is called first
  const bid = q.waiting.find((t) => t.code === b.data.code).id;
  await api(`/staff/tickets/${bid}`, { method: 'PATCH', token: pr.staffToken, body: { action: 'priority', value: true } });
  const called = await api('/staff/call-next', { method: 'POST', token: pr.staffToken });
  assert.equal(called.data.current.code, b.data.code);
});

test('Assessment-type services ask for a department from the list', async () => {
  await pool.query('UPDATE services SET ask_department = TRUE WHERE id = $1', [dp.serviceId]);
  const depts = (await api('/queue/settings')).data.departments;
  assert.ok(depts.length >= 2);

  assert.equal((await take(dp, person('nodept'))).status, 400);
  assert.equal((await take(dp, { ...person('baddept'), department: 'Not a department' })).status, 400);
  const ok = await take(dp, { ...person('dept'), department: depts[0] });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.department, depts[0]);

  // Other services ignore the department
  const other = await take(ot, { ...person('ignored'), department: depts[0] });
  assert.equal(other.data.department, null);
});

test('a window assigned to departments calls only those departments', async () => {
  const depts = (await api('/queue/settings')).data.departments;
  const first = await take(dp, { ...person('d1'), department: depts[0] }); // also one from the previous test
  const mine = await take(dp, { ...person('d2'), department: depts[1] });
  assert.equal(first.status, 201);
  await pool.query(`UPDATE users SET departments = $2 WHERE username = $1`, [dp.staffUsername, [depts[1]]]);

  const called = await api('/staff/call-next', { method: 'POST', token: dp.staffToken });
  assert.equal(called.data.current.code, mine.data.code, 'skips other departments');
  await api(`/staff/tickets/${called.data.current.id}`, { method: 'PATCH', token: dp.staffToken, body: { action: 'serve' } });
  const none = await api('/staff/call-next', { method: 'POST', token: dp.staffToken });
  assert.equal(none.data.current, null, 'nobody left for this window');
});

test('a window on break shows on the TV and opens again when it calls', async () => {
  const brk = await api('/staff/status', { method: 'POST', token: ot.staffToken, body: { status: 'break' } });
  assert.equal(brk.status, 200);
  const tvFor = async () => (await api('/queue/now-serving')).data.services.find((s) => s.serviceId === ot.serviceId);
  assert.deepEqual((await tvFor()).windowsOnBreak, [9]);
  assert.equal((await api('/staff/queue', { token: ot.staffToken })).data.windowStatus, 'break');

  await take(ot, person('after-break'));
  const called = await api('/staff/call-next', { method: 'POST', token: ot.staffToken });
  assert.ok(called.data.current, 'calling works and reopens the window');
  assert.deepEqual((await tvFor()).windowsOnBreak, []);

  // Can't go on break with a client at the window
  const busy = await api('/staff/status', { method: 'POST', token: ot.staffToken, body: { status: 'break' } });
  assert.equal(busy.status, 409);
  await api(`/staff/tickets/${called.data.current.id}`, { method: 'PATCH', token: ot.staffToken, body: { action: 'serve' } });
  assert.equal((await api('/staff/status', { method: 'POST', token: ot.staffToken, body: { status: 'nap' } })).status, 400);
});

test('a served client can rate the visit once, and it shows in reports', async () => {
  const t = await take(ot, person('rater'));
  assert.equal((await api(`/tickets/${t.data.code}/feedback`, { method: 'POST', body: { rating: 5 } })).status, 409, 'not before being served');
  // Serve everyone up to and including this client
  for (let i = 0; i < 5; i++) {
    const c = await api('/staff/call-next', { method: 'POST', token: ot.staffToken });
    await api(`/staff/tickets/${c.data.current.id}`, { method: 'PATCH', token: ot.staffToken, body: { action: 'serve' } });
    if (c.data.current.code === t.data.code) break;
  }

  assert.equal((await api(`/tickets/${t.data.code}/feedback`, { method: 'POST', body: { rating: 9 } })).status, 400);
  const ok = await api(`/tickets/${t.data.code}/feedback`, { method: 'POST', body: { rating: 4, comment: 'Fast service' } });
  assert.equal(ok.status, 201);
  assert.equal((await api(`/tickets/${t.data.code}`)).data.rated, true);
  assert.equal((await api(`/tickets/${t.data.code}/feedback`, { method: 'POST', body: { rating: 1 } })).status, 409, 'only once');

  const rep = (await api('/admin/reports', { token: ot.adminToken })).data;
  const row = rep.byService.find((s) => s.id === ot.serviceId);
  assert.equal(row.ratings, 1);
  assert.equal(Number(row.avg_rating), 4);
  assert.ok(rep.comments.some((x) => x.feedback === 'Fast service'));
});

test('staff can change their own password', async () => {
  const wrong = await api('/auth/password', { method: 'POST', token: ot.staffToken, body: { currentPassword: 'nope', newPassword: 'abcdefgh1' } });
  assert.equal(wrong.status, 400);
  const short = await api('/auth/password', { method: 'POST', token: ot.staffToken, body: { currentPassword: ot.password, newPassword: 'short' } });
  assert.equal(short.status, 400);
  const ok = await api('/auth/password', { method: 'POST', token: ot.staffToken, body: { currentPassword: ot.password, newPassword: 'NewPass-2026' } });
  assert.equal(ok.status, 200);
  const oldLogin = await api('/auth/login', { method: 'POST', body: { username: ot.staffUsername, password: ot.password } });
  assert.equal(oldLogin.status, 401);
  const newLogin = await api('/auth/login', { method: 'POST', body: { username: ot.staffUsername, password: 'NewPass-2026' } });
  assert.equal(newLogin.status, 200);
  assert.equal((await api('/auth/password', { method: 'POST', body: { currentPassword: 'x', newPassword: 'abcdefgh' } })).status, 401, 'needs login');
});
