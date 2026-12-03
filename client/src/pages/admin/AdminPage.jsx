import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api, setStaffSession, staffSession } from '../../api.js';
import { NavItem, StaffBar, UserChip } from '../../components/Brand.jsx';
import Icon from '../../components/Icon.jsx';

const TABS = [['reports', 'Reports', 'chart'], ['services', 'Services', 'layers'], ['staff', 'Staff accounts', 'users'], ['settings', 'Office settings', 'sliders']];
const input = 'input input-sm';
const labelCls = 'block text-sm font-semibold text-ink-900 [&>input]:mt-1.5 [&>select]:mt-1.5';
const iso = (d) => d.toLocaleDateString('en-CA'); // YYYY-MM-DD, local time
const today = () => iso(new Date());
const RANGES = {
  today: () => [today(), today()],
  week: () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return [iso(d), today()]; },
  month: () => { const d = new Date(); d.setDate(1); return [iso(d), today()]; },
};

export default function AdminPage() {
  const navigate = useNavigate();
  const session = staffSession();
  const [tab, setTab] = useState(() => window.location.hash.slice(1) || 'reports');
  if (!session) return <Navigate to="/staff/login" replace />;
  if (session.user.role !== 'admin') return <Navigate to="/staff" replace />;

  const go = (t) => { setTab(t); window.history.replaceState(null, '', `#${t}`); };
  return (
    <div className="min-h-dvh">
      <StaffBar title="Administrator" subtitle="BAO Queue">
        <NavItem to="/staff" icon="layers">Staff view</NavItem>
        <NavItem href="/display" newTab icon="monitor">TV display</NavItem>
        <NavItem href="/help#admin" newTab icon="help">Help</NavItem>
        <UserChip name={session.user.name} role="Administrator" />
        <NavItem onClick={() => { setStaffSession(null); navigate('/staff/login'); }} icon="log-out" label="Log out" />
      </StaffBar>
      <nav className="border-b border-ink-200 bg-white print:hidden" aria-label="Admin sections">
        <div className="safe-x mx-auto flex max-w-7xl gap-1 overflow-x-auto">
          {TABS.map(([id, label, icon]) => (
            <button key={id} onClick={() => go(id)} aria-current={tab === id ? 'page' : undefined}
              className={`flex shrink-0 cursor-pointer items-center gap-2 border-b-[3px] px-3.5 pt-4 pb-3.25 text-[15px] font-semibold ${tab === id ? 'border-brand-700 text-brand-700' : 'border-transparent text-ink-600 hover:text-ink-900'}`}>
              <Icon name={icon} size={18} />{label}
            </button>
          ))}
        </div>
      </nav>
      <main className="safe-x mx-auto max-w-7xl space-y-6 py-7">
        {tab === 'reports' && <Reports />}
        {tab === 'services' && <Services />}
        {tab === 'staff' && <Staff />}
        {tab === 'settings' && <Settings />}
      </main>
    </div>
  );
}

function useAdmin(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => api(`/admin${path}`, { auth: true }).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)), [path]);
  useEffect(() => { reload(); }, [reload]);
  return [data, reload, error];
}

const send = (path, method, body) => api(`/admin${path}`, { method, body, auth: true });

function Msg({ error, ok }) {
  if (error) return <p role="alert" className="notice notice-error text-sm"><Icon name="x" size={18} /><span>{error}</span></p>;
  if (ok) return <p role="status" className="notice notice-info text-sm"><Icon name="check" size={18} /><span>{ok}</span></p>;
  return null;
}

function Card({ title, children, right, flush = false, className = '' }) {
  return (
    <section className={`card overflow-hidden ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-200 px-5 py-4">
        <h2 className="font-display text-base font-bold">{title}</h2>
        {right}
      </div>
      <div className={flush ? '' : 'p-5'}>{children}</div>
    </section>
  );
}

const th = 'over bg-ink-50 px-5 py-3 text-left whitespace-nowrap text-ink-600';
const td = 'border-t border-ink-200 px-5 py-3.5';

// ---------------- Reports ----------------

function Reports() {
  const [[from, to], setRange] = useState(RANGES.today);
  const [r, , error] = useAdmin(`/reports?from=${from}&to=${to}`);
  const totals = r?.byService.reduce((a, s) => ({
    total: a.total + s.total, served: a.served + s.served, skipped: a.skipped + s.skipped,
  }), { total: 0, served: 0, skipped: 0 });
  const rated = r?.ratings?.reduce((a, x) => a + x.total, 0) ?? 0;
  const avgRating = rated ? (r.ratings.reduce((a, x) => a + x.rating * x.total, 0) / rated).toFixed(1) : null;
  const maxHour = Math.max(1, ...(r?.byHour.map((h) => h.total) ?? [1]));
  const active =Object.keys(RANGES).find((k) => { const [f, t] = RANGES[k](); return f === from && t === to; });
  const pct = (n, d) => (d ? `${Math.round((n / d) * 100)}%` : '—');
  const label = from === to
    ? new Date(`${from}T00:00`).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
    : `${new Date(`${from}T00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${new Date(`${to}T00:00`).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}`;

  function exportCsv() {
    const rows = [['Service', 'Total', 'Served', 'Skipped (no-show)', 'Transferred', 'Cancelled', 'Still waiting', 'Priority', 'Avg wait (min)', 'Avg service (min)', 'Ratings', 'Avg rating (1-5)'],
      ...r.byService.map((s) => [s.name, s.total, s.served, s.skipped, s.transferred, s.cancelled, s.still_waiting, s.priority,
        s.avg_wait_min ?? '', s.avg_service_min ?? '', s.ratings, s.avg_rating ?? '']),
      ...(r.byDepartment?.length ? [[], ['Department (Assessment)', 'Total', 'Served', 'Avg wait (min)'],
        ...r.byDepartment.map((d) => [d.department, d.total, d.served, d.avg_wait_min ?? ''])] : [])];
    const csv = rows.map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `bao-report-${from}${to !== from ? `-to-${to}` : ''}.csv`;
    a.click();
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] leading-8.5 font-extrabold tracking-tight text-brand-700">Reports</h1>
          <p className="mt-1 text-ink-600">{label}</p>
        </div>
        <div className="flex flex-wrap items-end gap-2 print:hidden">
          {[['today', 'Today'], ['week', 'This week'], ['month', 'This month']].map(([k, l]) => (
            <button key={k} onClick={() => setRange(RANGES[k]())}
              className={`h-10 cursor-pointer rounded-full border-[1.5px] px-4 text-sm font-semibold ${active === k ? 'border-brand-800 bg-brand-800 text-white' : 'border-ink-200 bg-white hover:border-ink-300'}`}>{l}</button>
          ))}
          <label className="text-[13px] font-semibold text-ink-600">From
            <input type="date" value={from} max={to} onChange={(e) => setRange([e.target.value, to < e.target.value ? e.target.value : to])} className={`${input} mt-1 block w-40`} />
          </label>
          <label className="text-[13px] font-semibold text-ink-600">To
            <input type="date" value={to} min={from} onChange={(e) => setRange([from, e.target.value])} className={`${input} mt-1 block w-40`} />
          </label>
          {r && <button onClick={exportCsv} className="btn btn-secondary btn-md"><Icon name="download" size={18} />CSV</button>}
          <button onClick={() => window.print()} className="btn btn-neutral btn-md" aria-label="Print report"><Icon name="printer" size={18} /></button>
        </div>
      </div>
      <Msg error={error} />
      {r && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
            <Kpi label="Tickets" value={totals.total} sub="All counters" />
            <Kpi label="Served" value={totals.served} sub={`${pct(totals.served, totals.total)} of tickets`} good />
            <Kpi label="No-shows" value={totals.skipped} sub="Skipped and not back" />
            <Kpi label="No-show rate" value={pct(totals.skipped, totals.total)} sub="Lower is better" />
            <Kpi label="Satisfaction" value={avgRating ? <span className="flex items-center gap-1.5">{avgRating}<Icon name="star" size={22} filled className="text-gold-500" /></span> : '—'}
              sub={`${rated} rating${rated === 1 ? '' : 's'}`} className="col-span-2 sm:col-span-1" />
          </div>

          <div className="grid items-start gap-6 xl:grid-cols-2">
            <Card title="By service" flush className="xl:col-span-2">
              <div className="overflow-x-auto">
                <table className="w-full text-[15px]">
                  <thead><tr>{['Service', 'Tickets', 'Served', 'No-show', 'Moved', 'Cancelled', 'Priority', 'Avg wait', 'Avg service', 'Rating'].map((h, i) => <th key={h} className={`${th} ${i ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
                  <tbody className="tabular-nums">
                    {r.byService.map((s) => (
                      <tr key={s.id}>
                        <td className={`${td} whitespace-nowrap`}><span className="flex items-center gap-2.5"><span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-800 font-display text-[13px] font-extrabold text-gold-400">{s.prefix}</span>{s.name}</span></td>
                        {[s.total, s.served, s.skipped, s.transferred, s.cancelled, s.priority ?? 0].map((n, i) => <td key={i} className={`${td} text-right`}>{n}</td>)}
                        <td className={`${td} text-right whitespace-nowrap`}>{s.avg_wait_min != null ? `${s.avg_wait_min} min` : '—'}</td>
                        <td className={`${td} text-right whitespace-nowrap`}>{s.avg_service_min != null ? `${s.avg_service_min} min` : '—'}</td>
                        <td className={`${td} text-right whitespace-nowrap`}>{s.avg_rating != null ? <span className="inline-flex items-center gap-1">{Number(s.avg_rating).toFixed(1)}<Icon name="star" size={14} filled className="text-gold-500" /><span className="text-ink-600">({s.ratings})</span></span> : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-ink-200 px-5 py-3 text-[13px] text-ink-600">Avg wait = from taking a number to being called. Avg service = time at the counter.</p>
            </Card>

            <Card title="Busiest hours" right={<span className="text-[13px] text-ink-600">Tickets taken</span>}>
              {r.byHour.length === 0 ? <p className="text-ink-600">No tickets in this period.</p> : (
                <ul className="space-y-2.5">
                  {r.byHour.map((h) => (
                    <li key={h.hour} className="flex items-center gap-3 text-[13px]">
                      <span className="w-12 shrink-0 text-right text-ink-600 tabular-nums">{fmtHour(h.hour)}</span>
                      <span className="h-3.5 flex-1 overflow-hidden rounded-full bg-ink-100">
                        <span className={`block h-3.5 rounded-full ${h.total === maxHour ? 'bg-gold-400' : 'bg-brand-700'}`} style={{ width: `${(h.total / maxHour) * 100}%` }} />
                      </span>
                      <span className="w-8 text-right font-display font-bold tabular-nums">{h.total}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="By transaction" flush>
              <SimpleTable head={['Service', 'Transaction', 'Tickets']} numeric={[2]} rows={r.byTransactionType.map((t) => [t.service, t.transaction_type, t.total])} />
            </Card>
            <Card title="By staff member" flush>
              <SimpleTable head={['Staff', 'Window', 'Served', 'Avg service']} numeric={[2, 3]}
                rows={r.byStaff.map((s) => [s.staff, s.window_no ?? '—', s.served, s.avg_service_min != null ? `${s.avg_service_min} min` : '—'])} />
            </Card>
            <Card title="Assessment by department" flush>
              <SimpleTable head={['Department', 'Tickets', 'Served', 'Avg wait']} numeric={[1, 2, 3]}
                rows={(r.byDepartment ?? []).map((d) => [d.department, d.total, d.served, d.avg_wait_min != null ? `${d.avg_wait_min} min` : '—'])} />
            </Card>

            <Card title="Client satisfaction" right={avgRating && <span className="text-[13px] text-ink-600">{avgRating} average from {rated} ratings</span>}>
              {rated === 0 ? <p className="text-ink-600">No ratings yet for this period.</p> : (
                <ul className="space-y-2.5">
                  {[5, 4, 3, 2, 1].map((n) => {
                    const c = r.ratings.find((x) => x.rating === n)?.total ?? 0;
                    return (
                      <li key={n} className="flex items-center gap-3 text-[13px]">
                        <span className="flex w-10 shrink-0 items-center justify-end gap-1 text-ink-600 tabular-nums">{n}<Icon name="star" size={14} filled className="text-gold-500" /></span>
                        <span className="h-3.5 flex-1 overflow-hidden rounded-full bg-ink-100">
                          <span className="block h-3.5 rounded-full bg-gold-400" style={{ width: `${(c / rated) * 100}%` }} />
                        </span>
                        <span className="w-8 text-right font-display font-bold tabular-nums">{c}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <Card title="Client comments" flush right={r.comments?.length > 0 && <span className="text-[13px] text-ink-600">{r.comments.length} comments</span>}>
              {!r.comments?.length ? <p className="px-5 py-6 text-ink-600">No comments for this period.</p> : (
                <ul className="max-h-105 divide-y divide-ink-200 overflow-y-auto">
                  {r.comments.map((c, i) => (
                    <li key={i} className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="flex text-gold-500" aria-label={`${c.rating} of 5 stars`}>
                          {[1, 2, 3, 4, 5].map((n) => <Icon key={n} name="star" size={14} filled={n <= c.rating} className={n <= c.rating ? '' : 'text-ink-300'} />)}
                        </span>
                        <span className="rounded-md bg-ink-100 px-2 text-[12px] leading-5 font-semibold text-ink-900">{c.service}</span>
                        <span className="text-[13px] text-ink-600">{new Date(c.rated_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
                      </div>
                      <p className="mt-1 text-[15px]">{c.feedback}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </>
  );
}

const fmtHour = (h) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

function Kpi({ label, value, sub, good = false, className = '' }) {
  return (
    <div className={`card flex flex-col gap-1.5 px-4 py-4 sm:px-5 sm:py-4.5 ${className}`}>
      <span className="over text-ink-600">{label}</span>
      <span className="font-display text-[30px] leading-9 font-extrabold">{value}</span>
      {sub && <span className={`text-[13px] ${good ? 'font-semibold text-brand-700' : 'text-ink-600'}`}>{sub}</span>}
    </div>
  );
}

function SimpleTable({ head, rows, numeric = [] }) {
  if (!rows.length) return <p className="px-5 py-6 text-ink-600">Nothing yet for this period.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[15px]">
        <thead><tr>{head.map((h, i) => <th key={h} className={`${th} ${numeric.includes(i) ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((row, i) => <tr key={i}>{row.map((c, j) => <td key={j} className={`${td} ${numeric.includes(j) ? 'text-right tabular-nums' : ''}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

// ---------------- Services ----------------

function Services() {
  const [services, reload, loadError] = useAdmin('/services');
  const [msg, setMsg] = useState({});
  const run = async (fn, ok) => {
    try { await fn(); setMsg({ ok }); reload(); } catch (e) { setMsg({ error: e.message }); }
  };
  if (!services) return <Msg error={loadError} />;
  return (
    <>
      <PageTitle title="Services" sub="Counters clients can choose, their cutoff times and transactions." />
      <Msg {...msg} />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        {services.map((s) => <ServiceCard key={s.id} s={s} run={run} />)}
      </div>
    </>
  );
}

function PageTitle({ title, sub, right }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-[28px] leading-8.5 font-extrabold tracking-tight text-brand-700">{title}</h1>
        {sub && <p className="mt-1 text-ink-600">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

function ServiceCard({ s, run }) {
  const [f, setF] = useState({
    name: s.name, description: s.description ?? '', avgServiceMinutes: Number(s.avg_service_minutes),
    cutoffTime: s.cutoff_time.slice(0, 5), isActive: s.is_active, publicKiosk: s.public_kiosk, askDepartment: s.ask_department,
  });
  const [newType, setNewType] = useState('');
  return (
    <Card
      title={<span className="flex items-center gap-3"><span className="flex size-9 items-center justify-center rounded-[10px] bg-brand-800 font-display text-base font-extrabold text-gold-400">{s.prefix}</span>{s.name}</span>}
      right={<span className={`pill ${s.is_active ? 'bg-brand-50 text-brand-700' : 'bg-ink-100 text-ink-600'}`}>{s.is_active ? 'Open' : 'Closed'}</span>}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run(() => send(`/services/${s.id}`, 'PATCH', f), `${f.name} saved`); }}>
        <label className={labelCls}>Name<input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className={labelCls}>Stop taking numbers at<input type="time" className={input} value={f.cutoffTime} onChange={(e) => setF({ ...f, cutoffTime: e.target.value })} /></label>
        <label className={`${labelCls} sm:col-span-2`}>Description shown to clients<input className={input} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        <label className={labelCls}>Usual minutes per client
          <input type="number" min="0.5" step="0.5" className={input} value={f.avgServiceMinutes} onChange={(e) => setF({ ...f, avgServiceMinutes: Number(e.target.value) })} />
          <span className="hint block font-normal">Used until today's real average is known.</span>
        </label>
        <div className="flex flex-col justify-center gap-2.5 text-sm">
          <label className="flex items-start gap-2.5"><input type="checkbox" className="mt-0.5 size-4 accent-brand-700" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> Open today (shown on the TV and to staff)</label>
          <label className="flex items-start gap-2.5"><input type="checkbox" className="mt-0.5 size-4 accent-brand-700" checked={f.publicKiosk} onChange={(e) => setF({ ...f, publicKiosk: e.target.checked })} /> Clients can take numbers by QR (off = walk-in at the counter only)</label>
          <label className="flex items-start gap-2.5"><input type="checkbox" className="mt-0.5 size-4 accent-brand-700" checked={!!f.askDepartment} onChange={(e) => setF({ ...f, askDepartment: e.target.checked })} /> Ask clients for their department (Assessment)</label>
        </div>
        <button className="btn btn-primary btn-md sm:col-span-2 sm:justify-self-start">Save service</button>
      </form>
      <div className="mt-5 border-t border-ink-200 pt-4">
        <p className="mb-2.5 text-sm font-semibold">Transactions</p>
        <ul className="mb-3 flex flex-wrap gap-2">
          {s.transaction_types.map((t) => (
            <li key={t.id}>
              <button title={t.isActive ? 'Click to hide' : 'Click to show again'}
                onClick={() => run(() => send(`/transaction-types/${t.id}`, 'PATCH', { isActive: !t.isActive }), `${t.name} ${t.isActive ? 'hidden' : 'shown'}`)}
                className={`cursor-pointer rounded-full border-[1.5px] px-3 py-1 text-[13px] font-semibold pointer-coarse:py-2 ${t.isActive ? 'border-brand-700 text-brand-700 hover:bg-brand-50' : 'border-ink-200 text-ink-400 line-through'}`}>
                {t.name}
              </button>
            </li>
          ))}
        </ul>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (newType.trim()) run(() => send(`/services/${s.id}/transaction-types`, 'POST', { name: newType }), `${newType} added`).then(() => setNewType('')); }}>
          <input className={`${input} max-w-xs`} placeholder="New transaction, e.g. Graduation fee" aria-label="New transaction" value={newType} onChange={(e) => setNewType(e.target.value)} />
          <button className="btn btn-secondary btn-md"><Icon name="plus" size={18} />Add</button>
        </form>
        <p className="hint">Click a transaction to hide it from clients (or show it again).</p>
      </div>
    </Card>
  );
}

// ---------------- Staff accounts ----------------

function Staff() {
  const [users, reload, loadError] = useAdmin('/users');
  const [services] = useAdmin('/services');
  const [settings] = useAdmin('/settings');
  const [msg, setMsg] = useState({});
  const [editing, setEditing] = useState(null); // user object or 'new'
  const run = async (fn, ok) => {
    try { await fn(); setMsg({ ok }); setEditing(null); reload(); } catch (e) { setMsg({ error: e.message }); }
  };
  if (!users) return <Msg error={loadError} />;
  return (
    <>
      <PageTitle title="Staff accounts" sub="Each person gets their own account. Disable accounts of staff who leave."
        right={<button onClick={() => setEditing('new')} className="btn btn-primary btn-md"><Icon name="user-plus" size={18} />New account</button>} />
      <Msg {...msg} />
      {editing && <UserForm user={editing === 'new' ? null : editing} services={services ?? []} departments={settings?.departments ?? []} onCancel={() => setEditing(null)} run={run} />}
      <Card title={`${users.length} accounts`} flush>
        <div className="overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead><tr>{['Name', 'Username', 'Role', 'Service', 'Window', 'Departments', 'Status', ''].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {users.map((u) => {
                const st = !u.is_active ? ['Disabled', 'bg-ink-100 text-ink-600'] : u.window_status === 'break' ? ['On break', 'bg-warn-50 text-warn-700']
                  : u.window_status === 'closed' ? ['Closed', 'bg-ink-100 text-ink-600'] : ['Active', 'bg-brand-50 text-brand-700'];
                return (
                  <tr key={u.id} className={u.is_active ? '' : 'text-ink-400'}>
                    <td className={`${td} font-medium whitespace-nowrap`}>{u.full_name}</td>
                    <td className={td}>{u.username}</td>
                    <td className={`${td} capitalize`}>{u.role}</td>
                    <td className={`${td} whitespace-nowrap`}>{u.service_name ?? '—'}</td>
                    <td className={td}>{u.window_no ?? '—'}</td>
                    <td className={`${td} text-[13px]`}>{u.departments?.length ? u.departments.map((d) => d.split(' - ')[0]).join(', ') : '—'}</td>
                    <td className={td}><span className={`pill ${st[1]}`}>{st[0]}</span></td>
                    <td className={`${td} text-right`}><button onClick={() => setEditing(u)} className="btn btn-ghost btn-md">Edit</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

function UserForm({ user, services, departments, onCancel, run }) {
  const [f, setF] = useState({
    fullName: user?.full_name ?? '', username: user?.username ?? '', password: '',
    role: user?.role ?? 'staff', serviceId: user?.service_id ?? '', windowNo: user?.window_no ?? '', isActive: user?.is_active ?? true,
    departments: user?.departments ?? [],
  });
  const asksDept = services.find((s) => String(s.id) === String(f.serviceId))?.ask_department;
  const toggleDept = (d) => setF({ ...f, departments: f.departments.includes(d) ? f.departments.filter((x) => x !== d) : [...f.departments, d] });
  function submit(e) {
    e.preventDefault();
    const body = {
      fullName: f.fullName, role: f.role,
      serviceId: f.serviceId ? Number(f.serviceId) : null, windowNo: f.windowNo ? Number(f.windowNo) : null,
      departments: asksDept ? f.departments : [],
      ...(f.password ? { password: f.password } : {}),
    };
    if (user) run(() => send(`/users/${user.id}`, 'PATCH', { ...body, isActive: f.isActive }), `${f.fullName} saved`);
    else run(() => send('/users', 'POST', { ...body, username: f.username }), `${f.fullName} created`);
  }
  return (
    <Card title={user ? `Edit ${user.full_name}` : 'New account'}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
        <label className={labelCls}>Full name<input required className={input} value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></label>
        <label className={labelCls}>Username<input required disabled={!!user} className={input} value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></label>
        <label className={labelCls}>{user ? 'New password (blank = keep)' : 'Password (8+ characters)'}
          <input type="password" minLength={8} required={!user} autoComplete="new-password" className={input} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </label>
        <label className={labelCls}>Role
          <select className={input} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            <option value="staff">Staff</option><option value="admin">Administrator</option>
          </select>
        </label>
        <label className={labelCls}>Service
          <select className={input} required={f.role === 'staff'} value={f.serviceId} onChange={(e) => setF({ ...f, serviceId: e.target.value })}>
            <option value="">{f.role === 'admin' ? 'None (any service)' : 'Choose…'}</option>
            {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className={labelCls}>Window no.<input type="number" min="1" max="99" className={input} value={f.windowNo} onChange={(e) => setF({ ...f, windowNo: e.target.value })} /></label>
        {asksDept && (
          <fieldset className="sm:col-span-3">
            <legend className="text-sm font-semibold">Departments this window serves</legend>
            <p className="hint mt-0.5 mb-2.5">None selected = all departments.</p>
            <div className="flex flex-wrap gap-2">
              {departments.map((d) => {
                const on = f.departments.includes(d);
                return (
                  <label key={d} title={d} className={`flex cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] px-3.5 py-1.5 text-sm font-semibold has-focus-visible:ring-2 has-focus-visible:ring-brand-700 ${on ? 'border-brand-800 bg-brand-800 text-white' : 'border-ink-200 bg-white hover:border-ink-300'}`}>
                    <input type="checkbox" className="sr-only" checked={on} onChange={() => toggleDept(d)} />
                    {on && <Icon name="check" size={16} className="text-gold-400" strokeWidth={2.5} />}{d.split(' - ')[0]}
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
        {user && <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" className="size-4 accent-brand-700" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> Account active</label>}
        <div className="flex gap-2 sm:col-span-3">
          <button className="btn btn-primary btn-md">{user ? 'Save' : 'Create account'}</button>
          <button type="button" onClick={onCancel} className="btn btn-neutral btn-md">Cancel</button>
        </div>
      </form>
    </Card>
  );
}

// ---------------- Settings ----------------

function Settings() {
  const [s, reload, loadError] = useAdmin('/settings');
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState({});
  useEffect(() => {
    if (s) setF({ openTime: s.open_time.slice(0, 5), graceMinutes: s.grace_minutes, alertThreshold: s.alert_threshold, dataRetentionDays: s.data_retention_days, displayNotice: s.display_notice,
      priorityEnabled: s.priority_enabled, departmentsText: (s.departments ?? []).join('\n') });
  }, [s]);
  if (!f) return <Msg error={loadError} />;
  async function save(e) {
    e.preventDefault();
    const { departmentsText, ...rest } = f;
    const body = { ...rest, departments: departmentsText.split('\n').map((d) => d.trim()).filter(Boolean) };
    try { await send('/settings', 'PATCH', body); setMsg({ ok: 'Settings saved. Screens use them right away.' }); reload(); } catch (err) { setMsg({ error: err.message }); }
  }
  const num = (k) => (e) => setF({ ...f, [k]: Number(e.target.value) });
  return (
    <>
      <PageTitle title="Office settings" sub="Rules every screen follows. Cutoff times are set per service, on the Services tab." />
      <Msg {...msg} />
      <div className="grid items-start gap-6 xl:grid-cols-[1fr_380px]">
        <Card title="Office rules">
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <label className={labelCls}>Office opens at<input type="time" className={input} value={f.openTime} onChange={(e) => setF({ ...f, openTime: e.target.value })} /></label>
            <label className={labelCls}>Grace period before skipping (minutes)<input type="number" min="1" max="60" className={input} value={f.graceMinutes} onChange={num('graceMinutes')} /></label>
            <label className={labelCls}>"Turn is near" alert, places away<input type="number" min="1" max="20" className={input} value={f.alertThreshold} onChange={num('alertThreshold')} /></label>
            <label className={labelCls}>Delete client details after (days)<input type="number" min="1" max="365" className={input} value={f.dataRetentionDays} onChange={num('dataRetentionDays')} />
              <span className="hint block font-normal">Names, IDs and numbers, as RA 10173 requires. Counts stay for reports.</span>
            </label>
            <label className={`${labelCls} sm:col-span-2`}>Notice on the TV display<input maxLength={200} className={input} value={f.displayNotice} onChange={(e) => setF({ ...f, displayNotice: e.target.value })} /></label>
            <label className={`flex cursor-pointer items-start gap-3.5 rounded-2xl border-2 p-4 sm:col-span-2 ${f.priorityEnabled ? 'border-gold-500 bg-gold-100' : 'border-ink-200 bg-white'}`}>
              <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-brand-700" checked={!!f.priorityEnabled} onChange={(e) => setF({ ...f, priorityEnabled: e.target.checked })} />
              <span>
                <span className="flex items-center gap-2 font-display font-bold"><Icon name="priority" size={18} className="text-gold-800" />Priority lane {f.priorityEnabled ? 'on' : 'off'}</span>
                <span className="mt-0.5 block text-sm text-ink-600">For senior citizens, PWDs and pregnant women (RA 9994, RA 10754). When on, clients can choose the priority lane when taking a number and are served before the regular line. Staff can move anyone back to the regular line.</span>
              </span>
            </label>
            <label className={`${labelCls} sm:col-span-2`}>Departments, one per line
              <textarea rows={7} className="input mt-1.5 h-auto py-2.5 text-[15px] leading-6 pointer-coarse:text-base" value={f.departmentsText} onChange={(e) => setF({ ...f, departmentsText: e.target.value })} />
              <span className="hint block font-normal">Asked when taking an Assessment number. Use "CODE - Full name", for example "SITE - School of Information Technology and Engineering".</span>
            </label>
            <button className="btn btn-primary btn-md sm:justify-self-start">Save settings</button>
          </form>
          <p className="hint mt-4">Numbers restart at 001 every day automatically.</p>
        </Card>
        <Card title="Screens and poster">
          <ul className="space-y-3 text-[15px]">
            <li className="flex items-start gap-3"><Icon name="monitor" className="mt-0.5 text-brand-700" /><span><a className="font-semibold text-brand-700 underline underline-offset-3" href="/display" target="_blank" rel="noreferrer">TV "Now Serving" display</a><span className="block text-[13px] text-ink-600">Open on the BAO TV in full screen (F11).</span></span></li>
            <li className="flex items-start gap-3"><Icon name="printer" className="mt-0.5 text-brand-700" /><span><a className="font-semibold text-brand-700 underline underline-offset-3" href="/qr" target="_blank" rel="noreferrer">QR poster</a><span className="block text-[13px] text-ink-600">Print and post at the BAO entrance.</span></span></li>
          </ul>
        </Card>
      </div>
    </>
  );
}
