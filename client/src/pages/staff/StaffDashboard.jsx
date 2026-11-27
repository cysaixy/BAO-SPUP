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
  const patch = (id, action) => api(`/staff/tickets/${id}${qs}`, { method: 'PATCH', body: { action }, auth: true });

  const cur = q?.current;
  const calledFor = cur ? Math.floor((now - new Date(cur.calledAt)) / 1000) : 0;
  const GRACE_MINUTES = q?.graceMinutes ?? 10;
  const graceOver = calledFor >= GRACE_MINUTES * 60;
  const serviceName = q?.services?.find((s) => s.id === (q.serviceId ?? serviceId))?.name ?? session.user.serviceName;
  const otherServices = (q?.services ?? []).filter((s) => s.id !== q?.serviceId);
  const btn = 'rounded-lg px-4 py-3 font-semibold disabled:opacity-50';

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
          <a href="/display" target="_blank" className="text-sm text-gold-300 underline">TV</a>
          <a href="/help#staff" target="_blank" className="text-sm text-gold-300 underline">Help</a>
          <button onClick={() => { setStaffSession(null); navigate('/staff/login'); }} className="text-sm text-brand-100 underline">Log out</button>
        </div>
      }
    />
    <main className="mx-auto max-w-5xl p-5">
      {!q && !error && <p className="py-10 text-center text-slate-500">Loading queue…</p>}
      {isAdmin && !serviceId && <p className="rounded-lg bg-gold-100 p-4 text-gold-700">Choose a service at the top to manage its queue.</p>}

      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p className="mb-4 rounded-lg bg-brand-50 p-3 text-sm text-brand-800">{notice}</p>}

      {(!isAdmin || serviceId) && q?.waiting && (
        <div className="grid gap-5 md:grid-cols-[1fr_320px]">
          <section className="space-y-5">
            {/* Current client */}
            <div className="rounded-2xl bg-white p-6 shadow-sm">
              {cur ? (
                <>
                  <p className="text-sm text-slate-500">Now serving</p>
                  <p className="text-6xl font-bold text-brand-900">{cur.number}</p>
                  <p className="mt-2 text-lg font-medium">{cur.clientName}</p>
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
                  <button disabled={busy || q.waiting.length === 0} onClick={() => act(() => post('/call-next'))} className={`${btn} bg-brand-800 px-10 text-xl text-white`}>
                    Call next{q.waiting[0] && ` (${q.waiting[0].number})`}
                  </button>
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
            {showWalkIn && <WalkInForm busy={busy} onSubmit={(body) => act(() => post('/walk-in', body), (r) => `Walk-in added as ${r.ticket.number}`).then(() => setShowWalkIn(false))} />}
            {q.waiting.length === 0 ? <p className="text-sm text-slate-500">No one is waiting.</p> : (
              <ol className="max-h-[60vh] divide-y overflow-y-auto">
                {q.waiting.map((t, i) => (
                  <li key={t.id} className="py-2 text-sm">
                    <span className="mr-2 text-slate-400">{i + 1}.</span><b>{t.number}</b> {t.clientName}
                    {t.transactionType && <span className="block pl-6 text-xs text-slate-500">{t.transactionType}{t.transferred && ' · transferred'}</span>}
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

function WalkInForm({ busy, onSubmit }) {
  const [f, setF] = useState({ clientType: 'student', clientName: '', clientIdNo: '' });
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
      <button disabled={busy} className="w-full rounded-lg bg-brand-800 py-2 text-sm font-semibold text-white">Add to queue</button>
    </form>
  );
}
