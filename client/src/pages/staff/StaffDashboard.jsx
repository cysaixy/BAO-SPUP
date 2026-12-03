import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api, setStaffSession, staffSession } from '../../api.js';
import { NavItem, StaffBar, UserChip } from '../../components/Brand.jsx';
import Icon from '../../components/Icon.jsx';
import { useLive } from '../../live.js';

const CLIENT_LABEL = { student: 'Student / Parent', employee: 'Employee', visitor: 'Visitor' };
const STATUS = [
  ['open', 'Open', 'bg-green-600', 'Your window is open'],
  ['break', 'On break', 'bg-gold-500', 'Your window is on break'],
  ['closed', 'Closed', 'bg-ink-400', 'Your window is closed'],
];
const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const deptCode = (d) => d?.split(' - ')[0];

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
  const logout = () => { setStaffSession(null); navigate('/staff/login'); };

  const cur = q?.current;
  const graceMinutes = q?.graceMinutes ?? 10;
  const calledFor = cur ? Math.max(0, Math.floor((now - new Date(cur.calledAt)) / 1000)) : 0;
  const graceOver = calledFor >= graceMinutes * 60;
  const svc = q?.services?.find((s) => s.id === (q.serviceId ?? serviceId));
  const serviceName = svc?.name ?? session.user.serviceName;
  const otherServices = (q?.services ?? []).filter((s) => s.id !== q?.serviceId);
  const ready = (!isAdmin || serviceId) && q?.waiting;
  // Assessment staff assigned to departments call only those (and clients with no department)
  const myDepts = svc?.ask_department && q?.myDepartments?.length ? q.myDepartments : null;
  const forMe = (t) => !myDepts || !t.department || myDepts.includes(t.department);
  const nextForMe = q?.waiting?.find(forMe);
  const status = q?.windowStatus ?? 'open';
  const setStatus = (st) => act(() => post('/status', { status: st }), STATUS.find(([v]) => v === st)[3]);
  const canPrioritize = (t) => q?.priorityEnabled || t.isPriority;

  return (
    <div className="min-h-dvh">
      <StaffBar title={serviceName ?? 'BAO Staff'}
        subtitle={[session.user.windowNo && `Window ${session.user.windowNo}`, isAdmin && 'Administrator'].filter(Boolean).join(', ') || null}>
        {isAdmin && (
          <select aria-label="Service to manage" value={serviceId ?? ''} onChange={(e) => setServiceId(Number(e.target.value) || null)}
            className="mr-1 h-10 max-w-44 rounded-[10px] border border-white/25 bg-brand-900 px-3 text-sm text-white focus:border-gold-400 focus:outline-none">
            <option value="">Choose service…</option>
            {q?.services?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
        <NavItem to="/staff" icon="layers" active>Queue</NavItem>
        {isAdmin && <NavItem to="/admin" icon="chart">Admin</NavItem>}
        <NavItem href="/display" newTab icon="monitor">TV display</NavItem>
        <NavItem href="/help#staff" newTab icon="help">Help</NavItem>
        <NavItem onClick={() => setShowPassword(true)} icon="key">Password</NavItem>
        <UserChip name={session.user.name} role={isAdmin ? 'Administrator' : 'Staff'} />
        <NavItem onClick={logout} icon="log-out" label="Log out" />
      </StaffBar>

      <main className="safe-x mx-auto max-w-7xl space-y-5 py-6 sm:py-7">
        {!q && !error && <p className="py-16 text-center text-ink-600">Loading queue…</p>}
        {isAdmin && !serviceId && (
          <p className="notice notice-warn text-sm"><Icon name="layers" size={18} /><span>Choose a service at the top to manage its queue.</span></p>
        )}

        {ready && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="over text-ink-600">Your window</span>
              <div role="radiogroup" aria-label="Window status" className="flex gap-1 rounded-xl bg-ink-100 p-1">
                {STATUS.map(([v, label, dot]) => (
                  <button key={v} type="button" role="radio" aria-checked={status === v} disabled={busy}
                    onClick={() => status !== v && setStatus(v)}
                    className={`flex cursor-pointer items-center gap-2 rounded-[10px] px-3 py-2 text-sm font-semibold whitespace-nowrap focus-visible:ring-2 focus-visible:ring-brand-700 focus-visible:outline-none sm:px-3.5 ${status === v ? 'bg-white text-ink-900 shadow-card' : 'text-ink-600 hover:text-ink-900'}`}>
                    <span className={`size-2 rounded-full ${dot}`} />{label}
                  </button>
                ))}
              </div>
            </div>
            {myDepts && (
              <p className="flex items-center gap-2 text-[13px] text-ink-600">
                <Icon name="school" size={18} className="text-brand-700" />You call clients of <b className="font-semibold text-ink-900">{myDepts.map(deptCode).join(', ')}</b>
              </p>
            )}
          </div>
        )}

        <div aria-live="polite" className="space-y-3 empty:hidden">
          {ready && status !== 'open' && (
            <div className="notice notice-warn flex-wrap items-center justify-between text-sm">
              <span className="flex items-start gap-2.5"><Icon name="coffee" size={18} />
                <span>Your window is <b className="font-semibold">{status === 'break' ? 'on break' : 'closed'}</b>. The TV shows this, and clients' wait estimates don't count your window.</span>
              </span>
              <button disabled={busy} onClick={() => setStatus('open')} className="btn btn-primary btn-md">Back to work</button>
            </div>
          )}
          {error && <p className="notice notice-error text-sm"><Icon name="x" size={18} /><span>{error}</span></p>}
          {notice && <p className="notice notice-info text-sm"><Icon name="check" size={18} /><span>{notice}</span></p>}
        </div>

        {ready && (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6">
            <section className="min-w-0 space-y-5 lg:space-y-6">
              {cur ? (
                <div className="card p-5 shadow-card sm:p-7">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="over text-ink-600">Now serving</p>
                    <span className="pill bg-brand-50 text-brand-700"><Icon name="clock" size={14} />Called {mmss(calledFor)} ago</span>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-3">
                    <p className="font-display text-[60px] leading-none font-extrabold tracking-tight text-brand-700 sm:text-[88px]">{cur.number}</p>
                    <div className="min-w-0 flex-1 basis-60">
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-display text-[22px] leading-7 font-bold sm:text-[26px] sm:leading-8">
                        {cur.clientName}{cur.isPriority && <PriorityBadge />}
                      </p>
                      {cur.department && <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-brand-700"><Icon name="school" size={16} />{cur.department}</p>}
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {[CLIENT_LABEL[cur.clientType] ?? cur.clientType, cur.clientIdNo, cur.contactNo, cur.transactionType, cur.transferred && 'Transferred']
                          .filter(Boolean).map((tag) => <span key={tag} className="rounded-lg bg-ink-100 px-2.5 py-1 text-[13px] font-medium">{tag}</span>)}
                      </div>
                    </div>
                  </div>
                  <div className="mt-6 rounded-[14px] border border-ink-200 bg-ink-50 px-4 py-3.5">
                    <div className="flex flex-wrap justify-between gap-2 text-[13px] leading-4.5">
                      <span>{graceOver ? <><b className="font-semibold">Grace period is over.</b> You may skip this client.</> : <><b className="font-semibold">Grace period:</b> the client has {graceMinutes} minutes to arrive</>}</span>
                      <span className={graceOver ? 'font-semibold text-danger-600' : 'text-ink-600'}>{graceOver ? 'Over' : `${mmss(graceMinutes * 60 - calledFor)} left`}</span>
                    </div>
                    <div className="mt-2.5 h-2 overflow-hidden rounded bg-ink-200">
                      <div className={`h-2 rounded transition-[width] ${graceOver ? 'bg-danger-600' : 'bg-brand-700'}`}
                        style={{ width: `${Math.min(100, (calledFor / (graceMinutes * 60)) * 100)}%` }} />
                    </div>
                  </div>
                  <div className="mt-6 grid grid-cols-3 gap-2.5 sm:flex sm:flex-wrap sm:gap-3">
                    <button disabled={busy} onClick={() => act(() => patch(cur.id, 'serve'), `${cur.number} served`)} className="btn btn-primary col-span-3 sm:min-w-40 sm:flex-1">
                      <Icon name="check" />Serve
                    </button>
                    <button disabled={busy} onClick={() => act(() => patch(cur.id, 'recall'), `${cur.number} called again`)} className="btn btn-secondary px-3 sm:px-6">
                      <Icon name="recall" className="hidden min-[400px]:block" />Recall
                    </button>
                    <button disabled={busy} className="btn btn-neutral px-3 sm:px-6"
                      onClick={() => { if (graceOver || confirm(`The grace period isn't over. Skip ${cur.number} anyway?`)) act(() => patch(cur.id, 'skip'), `${cur.number} skipped`); }}>
                      <Icon name="skip" className="hidden min-[400px]:block" />Skip
                    </button>
                    {otherServices.length > 0 && (
                      <TransferMenu busy={busy} services={otherServices}
                        onPick={(s) => confirm(`Transfer ${cur.number} to ${s.name}? They keep their place in line.`) &&
                          act(() => post(`/tickets/${cur.id}/transfer`, { toServiceId: s.id }), (r) => `${cur.number} transferred to ${s.name} as ${r.newTicket.number}`)} />
                    )}
                  </div>
                </div>
              ) : (
                <div className="card flex flex-col items-center px-5 py-10 text-center shadow-card">
                  <span className="flex size-14 items-center justify-center rounded-full bg-brand-50 text-brand-700"><Icon name="users" size={26} /></span>
                  <p className="mt-4 font-display text-xl font-bold">No client at your window</p>
                  <p className="mt-1 text-ink-600">
                    {nextForMe ? 'Call the next number when you are ready.' : q.waiting.length ? 'No one is waiting for your departments.' : 'No one is waiting right now.'}
                  </p>
                  <button disabled={busy || !nextForMe} onClick={() => act(() => post('/call-next'))} className="btn btn-primary mt-6 h-16 w-full px-10 text-xl sm:w-auto">
                    <Icon name="volume" size={22} />Call next{nextForMe && <span className="ml-1 rounded-lg bg-white/15 px-2.5 py-0.5 font-display text-lg">{nextForMe.number}</span>}
                  </button>
                  {status !== 'open' && <p className="hint">Calling the next number opens your window again.</p>}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                {[['users', 'Waiting', q.waiting.length], ['check', 'Served today', q.counts.served ?? 0], ['skip', 'Skipped', q.counts.skipped ?? 0], ['transfer', 'Transferred', q.counts.transferred ?? 0]].map(([icon, label, n]) => (
                  <div key={label} className="card flex flex-col gap-1.5 px-4 py-3.5 sm:px-5 sm:py-4">
                    <span className="over flex items-center gap-2 text-ink-600"><Icon name={icon} size={16} />{label}</span>
                    <span className="font-display text-[26px] leading-8 font-extrabold sm:text-[30px] sm:leading-9">{n}</span>
                  </div>
                ))}
              </div>

              {q.skipped.length > 0 && (
                <div className="card overflow-hidden">
                  <div className="px-5 pt-4 pb-2">
                    <h2 className="font-display text-base font-bold">Skipped today</h2>
                    <p className="mt-0.5 text-[13px] text-ink-600">If a skipped client arrives, put them back in line. They go 3 places behind.</p>
                  </div>
                  <ul>
                    {q.skipped.map((t) => (
                      <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-ink-200 px-5 py-3.5">
                        <b className="font-display font-bold text-brand-700">{t.number}</b>
                        <span className="min-w-0 flex-1 basis-40">
                          <span className="block truncate">{t.clientName}{t.isPriority && <> <PriorityBadge small /></>}</span>
                          <span className="mt-0.5 flex flex-wrap gap-x-3.5 gap-y-0.5 text-[13px] text-ink-600">
                            {t.transactionType && <span>{t.transactionType}</span>}
                            {t.calledAt && <span className="flex items-center gap-1"><Icon name="clock" size={13} />Skipped {time(t.calledAt)}</span>}
                          </span>
                        </span>
                        <button disabled={busy} onClick={() => act(() => patch(t.id, 'requeue'), `${t.number} is back in line`)} className="btn btn-secondary btn-md">Put back in line</button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <aside className="card min-w-0 overflow-hidden shadow-card">
              <div className="flex items-center justify-between gap-3 border-b border-ink-200 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <h2 className="font-display text-base font-bold">Waiting</h2>
                  <span className="min-w-7 rounded-full bg-brand-50 px-2 text-center font-display text-[13px] leading-6 font-bold text-brand-700">{q.waiting.length}</span>
                </div>
                <button onClick={() => setShowWalkIn((v) => !v)} className={`btn btn-md ${showWalkIn ? 'btn-neutral' : 'btn-secondary'}`}>
                  <Icon name={showWalkIn ? 'x' : 'user-plus'} size={18} />{showWalkIn ? 'Close' : 'Walk-in'}
                </button>
              </div>
              {showWalkIn && (
                <WalkInForm busy={busy} departments={svc?.ask_department ? q.departments : null} priorityEnabled={q.priorityEnabled}
                  onSubmit={(body) => act(() => post('/walk-in', body), (r) => `Walk-in added as ${r.ticket.number}`).then(() => setShowWalkIn(false))} />
              )}
              {q.waiting.length === 0 ? (
                <p className="px-5 py-8 text-center text-ink-600">No one is waiting.</p>
              ) : (
                <ol className="max-h-[62vh] overflow-y-auto">
                  {q.waiting.map((t, i) => {
                    const next = t.id === nextForMe?.id;
                    const mine = forMe(t);
                    return (
                      <li key={t.id} className={`flex items-start gap-3.5 border-b border-ink-200 py-3 pr-5 last:border-b-0 ${next ? 'border-l-4 border-l-gold-400 bg-gold-100 pl-4' : 'pl-5'}`}>
                        <span className="w-4.5 pt-0.5 text-right text-[13px] text-ink-400">{i + 1}</span>
                        <span className={`w-14.5 shrink-0 font-display font-bold ${mine ? 'text-brand-700' : 'text-ink-400'}`}>{t.number}</span>
                        <span className={`min-w-0 flex-1 ${mine ? '' : 'text-ink-400'}`}>
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="truncate font-medium">{t.clientName}</b>{t.isPriority && <PriorityBadge small />}</span>
                          <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-1.5 text-[13px] text-ink-600">
                            {t.department && <span className="rounded-md bg-ink-100 px-1.5 text-[12px] leading-5 font-semibold text-ink-900">{deptCode(t.department)}</span>}
                            <span>{t.transactionType || CLIENT_LABEL[t.clientType]}</span>
                            {t.transferred && <span className="rounded-md bg-brand-50 px-1.5 text-[12px] leading-5 font-semibold text-brand-700">Transferred</span>}
                            {!mine && <span className="rounded-md border border-ink-200 px-1.5 text-[12px] leading-5 text-ink-600">Other window</span>}
                          </span>
                          {canPrioritize(t) && (
                            <button disabled={busy} onClick={() => act(() => patch(t.id, 'priority', { value: !t.isPriority }),
                              t.isPriority ? `${t.number} moved to the regular line` : `${t.number} moved to the priority lane`)}
                              className="-mb-1.5 cursor-pointer py-2 text-[13px] font-semibold text-brand-700 underline underline-offset-2 disabled:opacity-50">
                              {t.isPriority ? 'Move to regular line' : 'Make priority'}
                            </button>
                          )}
                        </span>
                        {next ? <span className="pill bg-gold-400 text-brand-900">Next</span> : <span className="pt-0.5 text-[13px] text-ink-600">{CLIENT_LABEL[t.clientType]?.split(' ')[0]}</span>}
                      </li>
                    );
                  })}
                </ol>
              )}
            </aside>
          </div>
        )}
      </main>

      {showPassword && <ChangePassword onClose={(msg) => { setShowPassword(false); if (msg) setNotice(msg); }} />}
    </div>
  );
}

function PriorityBadge({ small = false }) {
  return (
    <span className={`pill bg-gold-400 font-bold tracking-wide text-brand-900 uppercase ${small ? 'px-2 py-0 text-[10px] leading-4' : 'text-[11px]'}`}>
      <Icon name="priority" size={small ? 12 : 14} />Priority
    </span>
  );
}

/** "Transfer" button with a small menu of the other services. */
function TransferMenu({ busy, services, onPick }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button type="button" disabled={busy} onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu" className="btn btn-secondary w-full px-3 sm:px-6">
        <Icon name="transfer" className="hidden min-[400px]:block" />Transfer<Icon name="chevron-down" size={18} className="hidden sm:block" />
      </button>
      {open && (
        <>
          <button type="button" aria-label="Close menu" className="fixed inset-0 z-10 cursor-default" onClick={() => setOpen(false)} />
          <div role="menu" className="absolute right-0 z-20 mt-2 w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-ink-200 bg-white py-1 shadow-raised">
            <p className="over px-4 pt-2 pb-1 text-[11px] text-ink-600">Move client to</p>
            {services.map((s) => (
              <button key={s.id} type="button" role="menuitem" onClick={() => { setOpen(false); onPick(s); }}
                className="flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left hover:bg-brand-50">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-800 font-display text-sm font-extrabold text-gold-400">{s.prefix}</span>
                <span className="font-medium">{s.name}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function WalkInForm({ busy, onSubmit, departments, priorityEnabled }) {
  const [f, setF] = useState({ clientType: 'student', clientName: '', clientIdNo: '', department: '', isPriority: false });
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(f); }} className="space-y-3 border-b border-ink-200 bg-ink-50 px-5 py-4">
      <p className="text-[13px] text-ink-600">For clients without a phone. They get the next number in this service.</p>
      <select value={f.clientType} onChange={(e) => setF({ ...f, clientType: e.target.value })} className="input input-sm" aria-label="Client type">
        <option value="student">Student / Parent</option>
        <option value="employee">Employee</option>
        <option value="visitor">Visitor / Supplier</option>
      </select>
      <input required placeholder="Name" aria-label="Name" value={f.clientName} onChange={(e) => setF({ ...f, clientName: e.target.value })} className="input input-sm" />
      <input placeholder="ID number (optional)" aria-label="ID number" value={f.clientIdNo} onChange={(e) => setF({ ...f, clientIdNo: e.target.value })} className="input input-sm" />
      {departments && (
        <select required aria-label="Department" value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })} className="input input-sm">
          <option value="">Department…</option>
          {departments.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      )}
      {priorityEnabled && (
        <label className="flex items-center gap-2.5 text-sm">
          <input type="checkbox" className="size-4 accent-brand-700" checked={f.isPriority} onChange={(e) => setF({ ...f, isPriority: e.target.checked })} />
          Senior citizen, PWD or pregnant (priority lane)
        </label>
      )}
      <button disabled={busy} className="btn btn-primary btn-md w-full">Add to queue</button>
    </form>
  );
}

/** Staff and admin change their own password (dialog). */
function ChangePassword({ onClose }) {
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  async function submit(e) {
    e.preventDefault();
    if (f.newPassword !== f.confirm) return setError('The new passwords do not match');
    setBusy(true); setError('');
    try {
      await api('/auth/password', { method: 'POST', auth: true, body: { currentPassword: f.currentPassword, newPassword: f.newPassword } });
      onClose('Password changed. Use the new one next time you sign in.');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="pw-title" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-brand-900/60 sm:items-center sm:p-6">
      <form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-t-3xl bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-raised sm:rounded-3xl sm:pb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="pw-title" className="font-display text-xl font-bold">Change my password</h2>
            <p className="mt-1 text-[13px] text-ink-600">Use 8 or more characters. You'll use it the next time you sign in.</p>
          </div>
          <button type="button" onClick={() => onClose()} aria-label="Close" className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-ink-100"><Icon name="x" /></button>
        </div>
        <label className="block"><span className="field-label">Current password</span>
          <input required autoFocus type="password" autoComplete="current-password" className="input" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} /></label>
        <label className="block"><span className="field-label">New password</span>
          <input required type="password" minLength={8} autoComplete="new-password" className="input" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} /></label>
        <label className="block"><span className="field-label">Type the new password again</span>
          <input required type="password" minLength={8} autoComplete="new-password" className="input" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></label>
        {error && <p role="alert" className="notice notice-error"><Icon name="x" size={18} /><span>{error}</span></p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => onClose()} className="btn btn-neutral">Cancel</button>
          <button disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : 'Change password'}</button>
        </div>
      </form>
    </div>
  );
}
