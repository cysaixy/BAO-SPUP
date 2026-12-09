import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api, setStaffSession, staffSession } from '../../api.js';
import { LiveBadge, MenuItem, MenuSeparator, NavItem, StaffBar, UserMenu } from '../../components/Brand.jsx';
import ChangePassword from '../../components/ChangePassword.jsx';
import Icon from '../../components/Icon.jsx';
import SegmentThumb from '../../components/SegmentThumb.jsx';
import { nameOnly } from '../../inputs.js';
import { useLive } from '../../live.js';

const CLIENT_LABEL = { student: 'Student / Parent', employee: 'Employee', visitor: 'Visitor' };
const STATUS = [
  ['open', 'Open', 'check-circle', 'Your window is open'],
  ['break', 'On break', 'coffee', 'Your window is on break'],
  ['closed', 'Closed', 'lock', 'Your window is closed'],
];
const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const deptCode = (d) => d?.split(' - ')[0];
const isTyping = (el) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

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
  const [skippedOpen, setSkippedOpen] = useState(false);
  const [tab, setTab] = useState('serving'); // phones and tablets: serving | waiting | skipped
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
  const serviceName = svc?.name ?? session?.user.serviceName;
  const otherServices = (q?.services ?? []).filter((s) => s.id !== q?.serviceId);
  const ready = (!isAdmin || serviceId) && q?.waiting;
  // Assessment staff assigned to departments call only those (and clients with no department)
  const myDepts = svc?.ask_department && q?.myDepartments?.length ? q.myDepartments : null;
  const forMe = (t) => !myDepts || !t.department || myDepts.includes(t.department);
  const nextForMe = q?.waiting?.find(forMe);
  const status = q?.windowStatus ?? 'open';
  const setStatus = (st) => act(() => post('/status', { status: st }), STATUS.find(([v]) => v === st)[3]);
  const canPrioritize = (t) => q?.priorityEnabled || t.isPriority;
  const windowNo = cur?.windowNo ?? session?.user.windowNo;
  // Display only: the admin picked another queue and its numbers haven't arrived yet
  const switching = Boolean(isAdmin && serviceId && q && q.serviceId !== serviceId);
  const subtitle = [session?.user.windowNo && `Window ${session.user.windowNo}`, isAdmin && 'Administrator'].filter(Boolean).join(', ') || null;

  const serve = () => act(() => patch(cur.id, 'serve'), `${cur.number} served`);
  const recall = () => act(() => patch(cur.id, 'recall'), `${cur.number} called again`);
  const skip = () => { if (graceOver || confirm(`The grace period isn't over. Skip ${cur.number} anyway?`)) act(() => patch(cur.id, 'skip'), `${cur.number} skipped`); };
  const transfer = (s) => confirm(`Transfer ${cur.number} to ${s.name}? They keep their place in line.`) &&
    act(() => post(`/tickets/${cur.id}/transfer`, { toServiceId: s.id }), (r) => `${cur.number} transferred to ${s.name} as ${r.newTicket.number}`);

  // Keyboard shortcuts at the counter computer: S serve, R recall, K skip (not while typing)
  useEffect(() => {
    const onKey = (e) => {
      if (!cur || busy || showPassword || e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTyping(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === 's') { e.preventDefault(); serve(); } else if (k === 'r') { e.preventDefault(); recall(); } else if (k === 'k') { e.preventDefault(); skip(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!session) return <Navigate to="/staff/login" replace />;

  const actionButtons = (mobile) => {
    const size = mobile ? 'h-14 flex-col gap-0.5 px-1 text-[13px] short:h-11 short:flex-row short:gap-1.5' : 'px-2.5 text-sm';
    const k = (key) => !mobile && <kbd className="rounded-md border border-current/25 px-1.5 text-[11px] leading-4 font-semibold opacity-70 pointer-coarse:hidden">{key}</kbd>;
    return (
      <>
        <button disabled={busy} onClick={serve} className={`btn btn-primary ${size}`}><Icon name="check" size={mobile ? 20 : 18} />Serve{k('S')}</button>
        <button disabled={busy} onClick={recall} className={`btn btn-secondary ${size}`}><Icon name="recall" size={18} />Recall{k('R')}</button>
        <button disabled={busy} onClick={skip} className={`btn btn-neutral ${size}`}><Icon name="skip" size={18} />Skip{k('K')}</button>
        {otherServices.length > 0 && <TransferMenu busy={busy} services={otherServices} onPick={transfer} mobile={mobile} />}
      </>
    );
  };

  return (
    <div className="min-h-dvh">
      <StaffBar title={serviceName ?? 'BAO Staff'} subtitle={subtitle}
        heading={isAdmin ? <ServicePicker services={q?.services ?? []} value={serviceId} onChange={setServiceId} subtitle={subtitle} busy={switching} /> : undefined}
        // Admins below large screens: the links get a row of their own, with labels (three equal columns on phones)
        navClassName={isAdmin ? 'max-lg:order-last max-lg:w-full max-lg:border-t max-lg:border-white/10 max-lg:pt-2 max-sm:grid max-sm:grid-cols-3 max-sm:[&>a]:min-w-0 max-sm:[&>a]:justify-center max-sm:[&>a]:gap-1.5 max-sm:[&>a]:px-1 max-sm:[&>a]:text-[13px]' : ''}
        right={(
          <>
            <LiveBadge connected={connected} />
            <UserMenu name={session.user.name} role={isAdmin ? 'Administrator' : 'Staff'}>
              <MenuItem icon="key" onClick={() => setShowPassword(true)}>Change password</MenuItem>
              <MenuItem icon="help" href="/help#staff" newTab>Staff guide</MenuItem>
              <MenuSeparator />
              <MenuItem icon="log-out" danger onClick={logout}>Log out</MenuItem>
            </UserMenu>
          </>
        )}>
        <NavItem to="/staff" icon="layers" active className="max-sm:hidden" label={isAdmin ? 'Queue' : undefined}>Queue</NavItem>
        {isAdmin && <NavItem to="/admin" icon="chart" label="Admin">Admin</NavItem>}
        <NavItem href="/display" newTab icon="monitor" label={isAdmin ? 'TV display' : undefined}>TV display</NavItem>
        <NavItem href="/help#staff" newTab icon="help" label={isAdmin ? 'Help' : undefined}>Help</NavItem>
      </StaffBar>

      {/* While another queue loads, the old one dims and can't be clicked, so nothing is done on the wrong queue */}
      <div aria-busy={switching || undefined} className={`transition-opacity duration-200 ${switching ? 'pointer-events-none opacity-55' : ''}`}>
      {ready && (
        <div className="border-b border-ink-200 bg-white">
          <div className="safe-x mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2.5 py-2.5">
            <div className="flex w-full items-center gap-3 sm:w-auto">
              <span className="over hidden text-ink-600 lg:inline">Your window</span>
              <div role="radiogroup" aria-label="Window status" className="relative grid flex-1 grid-cols-3 gap-1 rounded-xl bg-ink-100 p-1 sm:flex-none">
                <SegmentThumb index={STATUS.findIndex(([v]) => v === status)} count={STATUS.length} />
                {STATUS.map(([v, label, icon]) => (
                  <button key={v} type="button" role="radio" aria-checked={status === v} disabled={busy}
                    onClick={() => status !== v && setStatus(v)}
                    className={`relative flex cursor-pointer items-center justify-center gap-1.5 rounded-[9px] px-3 py-2 text-sm font-semibold whitespace-nowrap transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brand-700 focus-visible:outline-none disabled:cursor-wait ${status === v ? (v === 'open' ? 'text-brand-700' : 'text-warn-700') : 'text-ink-600 hover:text-ink-900'}`}>
                    <Icon name={icon} size={16} />{label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid w-full grid-cols-4 gap-2 sm:flex sm:w-auto" aria-label="Today">
              {[['users', q.waiting.length, 'waiting'], ['check', q.counts.served ?? 0, 'served'], ['skip', q.counts.skipped ?? 0, 'skipped'], ['transfer', q.counts.transferred ?? 0, 'moved']].map(([icon, n, label]) => (
                <span key={label} className="flex flex-col items-center rounded-[10px] border border-ink-200 px-1 py-1 text-xs text-ink-600 sm:flex-row sm:gap-1.5 sm:px-2.5 sm:py-1.5 sm:text-sm">
                  <Icon name={icon} size={16} className="max-sm:hidden" /><b className="font-display text-base font-extrabold text-ink-900 tabular-nums">{n}</b>{label}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      <main className={`safe-x mx-auto max-w-7xl space-y-5 py-5 sm:py-6 ${cur ? 'pb-32 short:pb-24 lg:pb-7' : ''}`}>
        {!q && !error && <p className="py-16 text-center text-ink-600">Loading queue…</p>}
        {isAdmin && !serviceId && (
          <p className="notice notice-warn text-sm"><Icon name="layers" size={18} /><span>Choose a service at the top to manage its queue.</span></p>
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
          // A new key for each queue, so the chosen queue fades in instead of jumping
          <div key={q.serviceId ?? 'none'} className="space-y-5 motion-safe:animate-fade-in">
            <div role="tablist" aria-label="Queue sections" className="relative grid grid-cols-3 gap-1 rounded-xl bg-ink-100 p-1 md:hidden">
              <SegmentThumb index={['serving', 'waiting', 'skipped'].indexOf(tab)} count={3} />
              {[['serving', 'Serving', null], ['waiting', 'Waiting', q.waiting.length], ['skipped', 'Skipped', q.skipped.length]].map(([id, label, n]) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                  className={`relative flex cursor-pointer items-center justify-center gap-1.5 rounded-[9px] px-2 py-2.5 text-sm font-semibold transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brand-700 focus-visible:outline-none ${tab === id ? 'text-brand-700' : 'text-ink-600'}`}>
                  {label}{n != null && <span className={`min-w-5 rounded-full px-1.5 text-center text-xs leading-5 tabular-nums transition-colors duration-200 ${tab === id ? 'bg-brand-50' : 'bg-white/70'}`}>{n}</span>}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_300px] lg:grid-cols-[minmax(0,1fr)_330px] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
              <section className={`min-w-0 space-y-5 md:block lg:space-y-6 ${tab === 'waiting' ? 'hidden' : ''}`}>
                <div className={`${tab === 'serving' ? '' : 'hidden'} md:block max-md:motion-safe:animate-fade-in`}>
                  {cur ? (
                    <div className="card overflow-hidden shadow-card lg:grid lg:grid-cols-[190px_minmax(0,1fr)] xl:grid-cols-[230px_minmax(0,1fr)]">
                      <div className="flex items-end justify-between gap-3 border-b-[5px] border-gold-400 bg-brand-800 px-5 py-4 text-white lg:flex-col lg:items-start lg:border-r-[5px] lg:border-b-0 lg:p-6">
                        <div>
                          <p className="over text-gold-400">Now serving</p>
                          <p className="mt-1 font-display text-[52px] leading-none font-extrabold tracking-tight whitespace-nowrap lg:text-5xl xl:text-[60px]">{cur.number}</p>
                        </div>
                        {windowNo && <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-gold-400 px-3 py-1.5 font-display text-sm font-extrabold text-brand-900"><Icon name="monitor" size={15} />Window {windowNo}</span>}
                      </div>
                      <div className="flex flex-col gap-4 p-5 lg:p-6">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0 flex-1">
                            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-display text-[22px] leading-7 font-bold sm:text-[26px] sm:leading-8">
                              {cur.clientName}{cur.isPriority && <PriorityBadge />}
                            </p>
                            {cur.department && <p className="mt-1 flex items-start gap-1.5 text-sm font-semibold text-brand-700"><Icon name="school" size={16} className="mt-0.5" />{cur.department}</p>}
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {[CLIENT_LABEL[cur.clientType] ?? cur.clientType, cur.clientIdNo, cur.contactNo, cur.transactionType, cur.transferred && 'Transferred']
                                .filter(Boolean).map((tag) => <span key={tag} className="rounded-lg bg-ink-100 px-2.5 py-1 text-[13px] font-medium">{tag}</span>)}
                            </div>
                            <p className="mt-3 flex items-center gap-1.5 text-[13px] text-ink-600"><Icon name="clock" size={15} />Called {mmss(calledFor)} ago</p>
                          </div>
                          <GraceRing seconds={calledFor} graceMinutes={graceMinutes} />
                        </div>
                        <div className="hidden gap-2.5 lg:grid lg:grid-cols-2 xl:grid-cols-[1.3fr_1fr_1fr_1.25fr]">{actionButtons(false)}</div>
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
                  {nextForMe && cur && <p className="mt-3 text-center text-[13px] text-ink-600 md:hidden">Up next: <b className="font-semibold text-ink-900">{nextForMe.number}</b>, {nextForMe.clientName}</p>}
                </div>

                <div className={`card overflow-hidden ${tab === 'skipped' ? '' : 'hidden'} ${q.skipped.length ? 'md:block' : 'md:hidden'} max-md:motion-safe:animate-fade-in`}>
                  <button type="button" onClick={() => setSkippedOpen((v) => !v)} aria-expanded={skippedOpen}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left md:hover:bg-ink-50">
                    <span className="flex flex-wrap items-center gap-2.5">
                      <span className="font-display text-base font-bold">Skipped today</span>
                      <span className="min-w-7 rounded-full bg-warn-50 px-2 text-center font-display text-[13px] leading-6 font-bold text-warn-700">{q.skipped.length}</span>
                      <span className="text-[13px] text-ink-600">Put back in line goes 3 places behind</span>
                    </span>
                    <Icon name="chevron-down" className={`hidden text-ink-600 transition-transform md:block ${skippedOpen ? 'rotate-180' : ''}`} />
                  </button>
                  <ul className={skippedOpen ? '' : 'md:hidden'}>
                    {q.skipped.length === 0 && <li className="border-t border-ink-200 px-5 py-8 text-center text-ink-600">No skipped clients today.</li>}
                    {q.skipped.map((t) => (
                      <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-ink-200 px-5 py-3.5">
                        <span className="flex h-8.5 w-14.5 shrink-0 items-center justify-center rounded-[10px] bg-warn-50 font-display text-[15px] font-bold text-warn-700">{t.number}</span>
                        <span className="min-w-0 flex-1 basis-40">
                          <span className="block truncate font-medium">{t.clientName}{t.isPriority && <> <PriorityBadge small /></>}</span>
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
              </section>

              <aside className={`card min-w-0 overflow-hidden shadow-card ${tab === 'waiting' ? '' : 'hidden'} md:block max-md:motion-safe:animate-fade-in`}>
                <div className="flex items-center justify-between gap-3 border-b border-ink-200 px-5 py-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="font-display text-base font-bold">Waiting</h2>
                      <span className="min-w-7 rounded-full bg-brand-50 px-2 text-center font-display text-[13px] leading-6 font-bold text-brand-700">{q.waiting.length}</span>
                    </div>
                    {myDepts && <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-600"><Icon name="school" size={14} />You call {myDepts.map(deptCode).join(', ')}</p>}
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
                  <ol className="md:max-h-[64vh] md:overflow-y-auto">
                    {q.waiting.map((t) => {
                      const next = t.id === nextForMe?.id;
                      const mine = forMe(t);
                      return (
                        <li key={t.id} tabIndex={canPrioritize(t) ? 0 : undefined}
                          className={`group flex items-start gap-3 border-b focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-700 border-ink-200 px-4 py-3 last:border-b-0 sm:px-5 ${next ? 'bg-gold-100 shadow-[inset_4px_0_0_var(--color-gold-400)]' : 'hover:bg-ink-50'} ${mine ? '' : 'opacity-55'}`}>
                          <span className={`flex h-8.5 w-14.5 shrink-0 items-center justify-center rounded-[10px] font-display text-[15px] font-bold ${next ? 'bg-brand-800 text-gold-400' : 'bg-brand-50 text-brand-700'}`}>{t.number}</span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="truncate font-semibold">{t.clientName}</b>{t.isPriority && <PriorityBadge small />}</span>
                            <span className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5 text-[13px] text-ink-600">
                              {t.department && <span className="rounded-md border border-ink-200 bg-white px-1.5 text-xs leading-5 font-semibold text-ink-900">{deptCode(t.department)}</span>}
                              <span>{t.transactionType || CLIENT_LABEL[t.clientType]}</span>
                              {t.transferred && <span className="rounded-md bg-brand-50 px-1.5 text-xs leading-5 font-semibold text-brand-700">Transferred</span>}
                              {!mine && <span className="rounded-md bg-ink-100 px-1.5 text-xs leading-5 text-ink-600">Other window</span>}
                            </span>
                          </span>
                          {(next || canPrioritize(t)) && (
                            <span className="flex shrink-0 flex-col items-end gap-1.5">
                              {next && <span className="pill bg-gold-400 text-brand-900">Next</span>}
                              {/* Shown when you point at the row or tab to it (always shown on touch screens) */}
                              {canPrioritize(t) && (
                                <button disabled={busy} onClick={() => act(() => patch(t.id, 'priority', { value: !t.isPriority }),
                                  t.isPriority ? `${t.number} moved to the regular line` : `${t.number} moved to the priority lane`)}
                                  className="hidden cursor-pointer rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-brand-700 group-hover:block group-focus-within:block hover:bg-brand-50 pointer-coarse:block">
                                  {t.isPriority ? 'Regular line' : 'Make priority'}
                                </button>
                              )}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </aside>
            </div>
          </div>
        )}
      </main>

      {ready && cur && (
        <div className={`fixed inset-x-0 bottom-0 z-30 grid gap-2 border-t border-ink-200 bg-white pt-3 pr-[max(0.75rem,env(safe-area-inset-right))] pb-[calc(0.75rem+env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] short:pt-2 short:pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-10px_24px_rgb(23_35_27/0.08)] lg:hidden ${otherServices.length ? 'grid-cols-[1.4fr_1fr_1fr_1fr]' : 'grid-cols-[1.4fr_1fr_1fr]'}`}>
          {actionButtons(true)}
        </div>
      )}
      </div>

      {showPassword && <ChangePassword onClose={(msg) => { setShowPassword(false); if (msg) setNotice(msg); }} />}
    </div>
  );
}

/**
 * Admin's queue switcher, shown as the page title in the green bar: letter badge, queue name and subtitle,
 * opening a list of the services. A spinner replaces the arrow while the chosen queue loads.
 */
function ServicePicker({ services, value, onChange, subtitle, busy = false }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const current = services.find((s) => s.id === value);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus(); } };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', esc);
    // Start on the chosen counter so arrow keys work right away
    (ref.current?.querySelector('[aria-selected="true"]') ?? ref.current?.querySelector('[role="option"]'))?.focus();
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', esc); };
  }, [open]);
  const move = (e) => { // Up and down arrows move between counters
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...ref.current.querySelectorAll('[role="option"]')];
    const i = items.indexOf(document.activeElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
  };
  const pick = (id) => { onChange(id); setOpen(false); };
  return (
    // Phones: the list spans the green bar (the bar is its frame), so it never runs off the screen
    <div className="relative min-w-0 max-sm:static" ref={ref}>
      <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-busy={busy || undefined} title={current?.name}
        aria-label={`Queue to manage: ${current?.name ?? 'none chosen'}`} onClick={() => setOpen((v) => !v)}
        className={`flex max-w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-xl py-1 pl-1 text-left text-white transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-gold-400 focus-visible:outline-none ${current ? `pr-2 hover:bg-white/10 ${open ? 'bg-white/10' : ''}` : 'bg-gold-400/15 pr-3 ring-[1.5px] ring-gold-400 hover:bg-gold-400/25'}`}>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-gold-400 font-display text-base font-extrabold text-brand-900">
          {current ? current.prefix : <Icon name="layers" size={18} />}
        </span>
        {/* Phones: up to two lines for long names (the role is in the avatar menu); wider: one line and the subtitle */}
        <span className="min-w-0">
          <span className="block font-display text-[15px] leading-4.5 font-bold max-sm:line-clamp-2 sm:truncate sm:text-[17px] sm:leading-5">{current?.name ?? 'Choose a service'}</span>
          {subtitle && <span className="block truncate text-[13px] leading-4 text-white/70 max-sm:hidden">{subtitle}</span>}
        </span>
        {busy
          ? <Icon name="loader" size={16} className="shrink-0 animate-spin text-gold-400 motion-reduce:animate-none" />
          : <Icon name="chevron-down" size={16} className={`shrink-0 text-white/75 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />}
      </button>
      {open && (
        <div role="listbox" aria-label="Services" onKeyDown={move}
          className="absolute z-40 mt-2 w-88 origin-top-left animate-pop-in overflow-hidden rounded-2xl border border-ink-200 bg-white p-1.5 text-ink-900 shadow-raised motion-reduce:animate-none max-sm:inset-x-4 max-sm:w-auto sm:left-0">
          <p className="over px-3 pt-2 pb-1.5 text-[11px] text-ink-600">Manage the queue of</p>
          {services.map((s) => {
            const on = s.id === value;
            return (
              <button key={s.id} type="button" role="option" aria-selected={on} onClick={() => pick(s.id)}
                className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors focus-visible:outline-none ${on ? 'bg-brand-50' : 'hover:bg-ink-50 focus-visible:bg-ink-50'} focus-visible:ring-2 focus-visible:ring-brand-700`}>
                <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg font-display text-base font-extrabold transition-colors ${on ? 'bg-brand-800 text-gold-400' : 'bg-ink-100 text-brand-700'}`}>{s.prefix}</span>
                <span className={`min-w-0 flex-1 text-[15px] leading-5 font-semibold ${on ? 'text-brand-800' : ''}`}>{s.name}</span>
                {on && <Icon name="check" size={18} strokeWidth={2.5} className="text-brand-700" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Ring that empties as the grace period runs out; red once it is over. */
function GraceRing({ seconds, graceMinutes }) {
  const total = graceMinutes * 60;
  const left = Math.max(0, total - seconds);
  const over = left === 0;
  const C = 2 * Math.PI * 36;
  return (
    <div className="relative size-19 shrink-0 sm:size-21" role="img" aria-label={over ? 'Grace period is over' : `${mmss(left)} of grace period left`}>
      <svg viewBox="0 0 84 84" className="absolute inset-0 size-full">
        <circle cx="42" cy="42" r="36" fill="none" strokeWidth="8" className="stroke-ink-100" />
        <circle cx="42" cy="42" r="36" fill="none" strokeWidth="8" strokeLinecap="round" transform="rotate(-90 42 42)"
          strokeDasharray={C} strokeDashoffset={over ? 0 : C * (1 - left / total)}
          className={`transition-[stroke-dashoffset] duration-1000 ${over ? 'stroke-danger-600' : 'stroke-brand-700'}`} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <b className={`font-display text-base leading-5 font-extrabold sm:text-lg ${over ? 'text-danger-600' : ''}`}>{over ? 'Over' : mmss(left)}</b>
        <span className="text-[10px] leading-3 text-ink-600 sm:text-[11px]">{over ? 'may skip' : 'grace left'}</span>
      </div>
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

/** "Transfer" button with a small menu of the other services (opens upward in the phone action bar). */
function TransferMenu({ busy, services, onPick, mobile = false }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button type="button" disabled={busy} onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu"
        className={`btn btn-secondary w-full ${mobile ? 'h-14 flex-col gap-0.5 px-1 text-[13px] short:h-11 short:flex-row short:gap-1.5' : 'px-2.5 text-sm'}`}>
        <Icon name="transfer" size={18} />{mobile ? 'Move' : 'Transfer'}{!mobile && <Icon name="chevron-down" size={16} />}
      </button>
      {open && (
        <>
          <button type="button" aria-label="Close menu" className="fixed inset-0 z-10 cursor-default" onClick={() => setOpen(false)} />
          <div role="menu" className={`absolute right-0 z-20 w-64 max-w-[calc(100vw-2rem)] animate-pop-in overflow-hidden rounded-xl border border-ink-200 bg-white py-1 shadow-raised motion-reduce:animate-none ${mobile ? 'bottom-full mb-2 origin-bottom-right' : 'mt-2 origin-top-right'}`}>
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
      <input required placeholder="Name" aria-label="Name" value={f.clientName} onChange={(e) => setF({ ...f, clientName: nameOnly(e.target.value) })} className="input input-sm" autoCapitalize="words" />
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
