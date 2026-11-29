import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api, setStaffSession, staffSession } from '../../api.js';
import { BrandHeader } from '../../components/Brand.jsx';
import { useLive } from '../../live.js';



export default function StaffDashboard() {
  const navigate = useNavigate();
  const session = staffSession();
  const isAdmin = session?.user.role === 'admin';
  const [serviceId, setServiceId] = useState(session?.user.serviceId ?? null);
  const [q, setQ] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [showWalkIn, setShowWalkIn] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [now, setNow] = useState(Date.now());

  const qs = isAdmin && serviceId ? `?serviceId=${serviceId}` : '';
  const load = useCallback(() => {
    if (isAdmin && !serviceId) return api('/services').then((services) => setQ({ services, waiting: [], skipped: [], counts: {} }));
    return api(`/staff/queue${qs}`, { auth: true }).then((d) => { setQ(d); setError(''); }).catch((e) => setError(e.message));
  }, [qs, isAdmin, serviceId]);

  const activeService = isAdmin ? serviceId : session?.user.serviceId;
  const connected = useLive(session && activeService ? { serviceId: activeService } : null, () => load());

  useEffect(() => {
    if (!session) return;
    load();
    const poll = setInterval(load, connected ? 30_000 : 5000); // safety net; live updates do the real work
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(poll); clearInterval(tick); };
  }, [load, connected]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!session) return <Navigate to="/staff/login" replace />;

  async function act(fn, okMsg) {
    setBusy(true); setError(''); setNotice('');
    try {
      const r = await fn();
      if (r?.message) setNotice(r.message);
      else if (okMsg) setNotice(typeof okMsg === 'function' ? okMsg(r) : okMsg);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const post = (path, body) => api(`/staff${path}${qs}`, { method: 'POST', body, auth: true });
  const patch = (id, action, extra) => api(`/staff/tickets/${id}${qs}`, { method: 'PATCH', body: { action, ...extra }, auth: true });

  const cur = q?.current;
  const calledFor = cur ? Math.floor((now - new Date(cur.calledAt)) / 1000) : 0;
  const GRACE_MINUTES = q?.graceMinutes ?? 10;
  const graceOver = calledFor >= GRACE_MINUTES * 60;
  const serviceName = q?.services?.find((s) => s.id === (q.serviceId ?? serviceId))?.name ?? session.user.serviceName;
  const otherServices = (q?.services ?? []).filter((s) => s.id !== q?.serviceId);
  const btn = 'rounded-lg px-4 py-3 font-semibold disabled:opacity-50';
  const svc = q?.services?.find((s) => s.id === q.serviceId);
  // Assessment staff assigned to departments call only those (and clients with no department)
  const myDepts = svc?.ask_department && q?.myDepartments?.length ? q.myDepartments : null;
  const forMe = (t) => !myDepts || !t.department || myDepts.includes(t.department);
  const nextForMe = q?.waiting?.find(forMe);
  const status = q?.windowStatus ?? 'open';
  const setStatus = (st, msg) => act(() => post('/status', { status: st }), msg);

  return (
    <>
    <BrandHeader wide
      title={`${serviceName ?? 'BAO Staff'}${session.user.windowNo ? ` · Window ${session.user.windowNo}` : ''}`}
      subtitle={`${session.user.name}${isAdmin ? ' · Administrator' : ''}`}
      right={
        <div className="flex flex-wrap items-center justify-end gap-3">
          {isAdmin && (
            <select value={serviceId ?? ''} onChange={(e) => setServiceId(Number(e.target.value) || null)} className="rounded-lg border border-gold-400 bg-brand-900 px-2 py-1.5 text-sm text-white">
              <option value="">Choose service…</option>
              {q?.services?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          {isAdmin && <a href="/admin" className="rounded-lg bg-gold-400 px-3 py-1.5 text-sm font-semibold text-brand-900">Admin</a>}
          {(!isAdmin || serviceId) && q?.waiting && (
            <select aria-label="My window status" value={status} disabled={busy}
              onChange={(e) => setStatus(e.target.value, { open: 'Your window is open', break: 'Your window is on break', closed: 'Your window is closed' }[e.target.value])}
              className={`rounded-lg border px-2 py-1.5 text-sm font-semibold ${status === 'open' ? 'border-green-300 bg-green-600 text-white' : 'border-amber-300 bg-amber-100 text-amber-900'}`}>
              <option value="open">● Open</option>
              <option value="break">On break</option>
              <option value="closed">Closed</option>
            </select>
          )}
          <a href="/display" target="_blank" className="text-sm text-gold-300 underline">TV</a>
          <a href="/help#staff" target="_blank" className="text-sm text-gold-300 underline">Help</a>
          <button onClick={() => setShowPassword(true)} className="text-sm text-gold-300 underline">Change password</button>
          <button onClick={() => { setStaffSession(null); navigate('/staff/login'); }} className="text-sm text-brand-100 underline">Log out</button>
        </div>
      }
    />
    <main className="mx-auto max-w-5xl p-5">
      {!q && !error && <p className="py-10 text-center text-slate-500">Loading queue…</p>}
      {isAdmin && !serviceId && <p className="rounded-lg bg-gold-100 p-4 text-gold-700">Choose a service at the top to manage its queue.</p>}

      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p className="mb-4 rounded-lg bg-brand-50 p-3 text-sm text-brand-800">{notice}</p>}
      {showPassword && <ChangePassword onClose={(msg) => { setShowPassword(false); if (msg) setNotice(msg); }} />}
      {(!isAdmin || serviceId) && q?.waiting && status !== 'open' && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <span>Your window is <b>{status === 'break' ? 'on break' : 'closed'}</b>. The TV shows this, and it isn't counted in clients' wait estimates.</span>
          <button disabled={busy} onClick={() => setStatus('open', 'Your window is open')} className="rounded-lg bg-green-600 px-3 py-1.5 font-semibold text-white">Back to work</button>
        </div>
      )}

      {(!isAdmin || serviceId) && q?.waiting && (
        <div className="grid gap-5 md:grid-cols-[1fr_320px]">
          <section className="space-y-5">
            {/* Current client */}
            <div className="rounded-2xl bg-white p-6 shadow-sm">
              {cur ? (
                <>
                  <p className="text-sm text-slate-500">Now serving</p>
                  <p className="text-6xl font-bold text-brand-900">{cur.number}</p>
                  <p className="mt-2 text-lg font-medium">{cur.clientName}{cur.isPriority && <PriorityBadge />}</p>
                  {cur.department && <p className="text-sm font-medium text-brand-800">{cur.department}</p>}
                  <p className="text-sm text-slate-600">
                    {cur.clientType}{cur.clientIdNo && ` · ${cur.clientIdNo}`}{cur.contactNo && ` · ${cur.contactNo}`}
                    {cur.transactionType && ` · ${cur.transactionType}`}{cur.transferred && ' · transferred'}
                  </p>
                  <p className={`mt-2 text-sm ${graceOver ? 'font-semibold text-red-700' : 'text-slate-500'}`}>
                    Called {Math.floor(calledFor / 60)}:{String(calledFor % 60).padStart(2, '0')} ago
                    {graceOver ? ' — grace period over, you may skip' : ` (grace period ${GRACE_MINUTES} min)`}
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button disabled={busy} onClick={() => act(() => patch(cur.id, 'serve'), `${cur.number} served`)} className={`${btn} bg-green-600 text-white`}>Serve</button>
                    <button disabled={busy} onClick={() => act(() => patch(cur.id, 'recall'), `${cur.number} called again`)} className={`${btn} bg-amber-100 text-amber-900`}>Recall</button>
                    <button disabled={busy} onClick={() => { if (graceOver || confirm(`Grace period isn't over. Skip ${cur.number} anyway?`)) act(() => patch(cur.id, 'skip'), `${cur.number} skipped`); }} className={`${btn} bg-slate-200 text-slate-800`}>Skip</button>
                    {otherServices.map((s) => (
                      <button key={s.id} disabled={busy}
                        onClick={() => confirm(`Transfer ${cur.number} to ${s.name}? They keep their place in line.`) &&
                          act(() => post(`/tickets/${cur.id}/transfer`, { toServiceId: s.id }), (r) => `${cur.number} transferred to ${s.name} as ${r.newTicket.number}`)}
                        className={`${btn} border border-brand-800 text-brand-800`}>
                        Transfer to {s.name}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="text-center">
                  <p className="mb-4 text-slate-500">No client at your window</p>
                  <button disabled={busy || !nextForMe} onClick={() => act(() => post('/call-next'))} className={`${btn} bg-brand-800 px-10 text-xl text-white`}>
                    Call next{nextForMe && ` (${nextForMe.number})`}
                  </button>
                  {myDepts && <p className="mt-3 text-xs text-slate-500">You call clients of: {myDepts.map((d) => d.split(' - ')[0]).join(', ')}</p>}
                </div>
              )}
            </div>

            <div className="grid grid-cols-4 gap-3 text-center">
              {[['Waiting', q.waiting.length], ['Served', q.counts.served ?? 0], ['Skipped', q.counts.skipped ?? 0], ['Transferred', q.counts.transferred ?? 0]].map(([l, n]) => (
                <div key={l} className="rounded-xl bg-white p-3 shadow-sm"><p className="text-2xl font-bold">{n}</p><p className="text-xs text-slate-500">{l}</p></div>
              ))}
            </div>

            {q.skipped.length > 0 && (
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <h2 className="mb-2 font-semibold">Skipped today</h2>
                <p className="mb-3 text-xs text-slate-500">If a skipped client arrives, put them back in line 3 places behind.</p>
                <ul className="divide-y">
                  {q.skipped.map((t) => (
                    <li key={t.id} className="flex items-center justify-between py-2">
                      <span><b>{t.number}</b> · {t.clientName}</span>
                      <button disabled={busy} onClick={() => act(() => patch(t.id, 'requeue'), `${t.number} is back in line`)} className="text-sm font-medium text-brand-800 underline">Put back in line</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <aside className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Waiting ({q.waiting.length})</h2>
              <button onClick={() => setShowWalkIn((v) => !v)} className="text-sm font-medium text-brand-800 underline">+ Walk-in</button>
            </div>
            {showWalkIn && <WalkInForm busy={busy} departments={svc?.ask_department ? q.departments : null} priorityEnabled={q.priorityEnabled} onSubmit={(body) => act(() => post('/walk-in', body), (r) => `Walk-in added as ${r.ticket.number}`).then(() => setShowWalkIn(false))} />}
            {q.waiting.length === 0 ? <p className="text-sm text-slate-500">No one is waiting.</p> : (
              <ol className="max-h-[60vh] divide-y overflow-y-auto">
                {q.waiting.map((t, i) => (
                  <li key={t.id} className={`py-2 text-sm ${forMe(t) ? '' : 'opacity-50'}`}>
                    <span className="mr-2 text-slate-400">{i + 1}.</span><b>{t.number}</b> {t.clientName}{t.isPriority && <PriorityBadge />}
                    {(t.transactionType || t.department || t.transferred) && (
                      <span className="block pl-6 text-xs text-slate-500">
                        {[t.department?.split(' - ')[0], t.transactionType, t.transferred && 'transferred'].filter(Boolean).join(' · ')}
                      </span>
                    )}
                    {(q.priorityEnabled || t.isPriority) && (
                      <button disabled={busy} onClick={() => act(() => patch(t.id, 'priority', { value: !t.isPriority }),
                        t.isPriority ? `${t.number} moved to the regular line` : `${t.number} moved to the priority lane`)}
                        className="ml-6 text-xs text-brand-700 underline">
                        {t.isPriority ? 'Move to regular line' : 'Make priority'}
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </aside>
        </div>
      )}
    </main>
    </>
  );
}

function PriorityBadge() {
  return <span className="ml-2 rounded-full bg-gold-400 px-2 py-0.5 align-middle text-[10px] font-bold text-brand-900">PRIORITY</span>;
}

function WalkInForm({ busy, onSubmit, departments, priorityEnabled }) {
  const [f, setF] = useState({ clientType: 'student', clientName: '', clientIdNo: '', department: '', isPriority: false });
  const input = 'w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm';
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(f); }} className="mb-4 space-y-2 rounded-lg bg-slate-50 p-3">
      <select value={f.clientType} onChange={(e) => setF({ ...f, clientType: e.target.value })} className={input}>
        <option value="student">Student / Parent</option>
        <option value="employee">Employee</option>
        <option value="visitor">Visitor / Supplier</option>
      </select>
      <input required placeholder="Name" value={f.clientName} onChange={(e) => setF({ ...f, clientName: e.target.value })} className={input} />
      <input placeholder="ID number (optional)" value={f.clientIdNo} onChange={(e) => setF({ ...f, clientIdNo: e.target.value })} className={input} />
      {departments && (
        <select required aria-label="Department" value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })} className={input}>
          <option value="">Department…</option>
          {departments.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      )}
      {priorityEnabled && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.isPriority} onChange={(e) => setF({ ...f, isPriority: e.target.checked })} /> Senior / PWD / pregnant (priority)
        </label>
      )}
      <button disabled={busy} className="w-full rounded-lg bg-brand-800 py-2 text-sm font-semibold text-white">Add to queue</button>
    </form>
  );
}

/** Staff and admin change their own password. */
function ChangePassword({ onClose }) {
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const input = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
  async function submit(e) {
    e.preventDefault();
    if (f.newPassword !== f.confirm) return setError('The new passwords do not match');
    setBusy(true); setError('');
    try {
      await api('/auth/password', { method: 'POST', auth: true, body: { currentPassword: f.currentPassword, newPassword: f.newPassword } });
      onClose('Password changed. Use the new one next time you log in.');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="mb-5 grid gap-3 rounded-2xl border-t-4 border-gold-400 bg-white p-5 shadow-sm sm:grid-cols-3">
      <h2 className="font-display text-lg font-extrabold text-brand-600 sm:col-span-3">Change my password</h2>
      <label className="text-sm">Current password
        <input required type="password" autoComplete="current-password" className={input} value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} /></label>
      <label className="text-sm">New password (8+ characters)
        <input required type="password" minLength={8} autoComplete="new-password" className={input} value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} /></label>
      <label className="text-sm">Type the new password again
        <input required type="password" minLength={8} autoComplete="new-password" className={input} value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></label>
      {error && <p className="text-sm text-red-700 sm:col-span-3">{error}</p>}
      <div className="flex gap-2 sm:col-span-3">
        <button disabled={busy} className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Change password</button>
        <button type="button" onClick={() => onClose()} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
      </div>
    </form>
  );
}
