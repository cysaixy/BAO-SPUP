import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api, setStaffSession, staffSession } from '../../api.js';
import { MenuItem, MenuSeparator, NavItem, StaffBar, UserMenu } from '../../components/Brand.jsx';
import ChangePassword from '../../components/ChangePassword.jsx';
import Icon from '../../components/Icon.jsx';
import SegmentThumb from '../../components/SegmentThumb.jsx';

// [id, label, icon, shorter label for phones]
const TABS = [['reports', 'Reports', 'chart', 'Reports'], ['services', 'Services', 'layers', 'Services'], ['staff', 'Staff accounts', 'users', 'Staff'], ['settings', 'Office settings', 'sliders', 'Settings']];
// Report periods: [id, label, shorter label for phones]
const PERIODS = [['today', 'Today', 'Today'], ['week', 'This week', 'Week'], ['month', 'This month', 'Month'], ['custom', 'Custom', 'Custom']];
const SCREENS = [['/display', 'TV display', 'monitor'], ['/qr', 'QR poster', 'qr'], ['/help#admin', 'Admin guide', 'help']];
const input = 'input input-sm';
const labelCls = 'block text-sm font-semibold text-ink-900 [&>input]:mt-1.5 [&>select]:mt-1.5';
const iso = (d) => d.toLocaleDateString('en-CA'); // YYYY-MM-DD, local time
const today = () => iso(new Date());
const RANGES = {
  today: () => [today(), today()],
  week: () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return [iso(d), today()]; },
  month: () => { const d = new Date(); d.setDate(1); return [iso(d), today()]; },
};
const initials = (name) => (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const deptCode = (d) => d.split(' - ')[0];

export default function AdminPage() {
  const navigate = useNavigate();
  const session = staffSession();
  const [tab, setTab] = useState(() => window.location.hash.slice(1) || 'reports');
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState('');
  const unsaved = useRef(false); // Office settings tells us when it has changes not saved yet
  if (!session) return <Navigate to="/staff/login" replace />;
  if (session.user.role !== 'admin') return <Navigate to="/staff" replace />;

  const go = (t) => {
    if (t === tab) return;
    if (unsaved.current && !confirm('You have settings that are not saved. Leave without saving?')) return;
    unsaved.current = false;
    setTab(t); setNotice(''); window.history.replaceState(null, '', `#${t}`);
  };
  // Side list on large screens; on phones an icon over a short label in four equal columns, on tablets one row
  const tabButton = (id, label, icon, side, short = label) => (
    <button key={id} type="button" onClick={() => go(id)} aria-current={tab === id ? 'page' : undefined}
      className={side
        ? `flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] font-semibold transition-colors ${tab === id ? 'bg-brand-50 text-brand-700' : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900'}`
        : `flex min-w-0 cursor-pointer flex-col items-center gap-1 border-b-[3px] px-1 pt-2.5 pb-2 text-xs font-semibold transition-colors focus-visible:bg-ink-50 focus-visible:outline-none sm:shrink-0 sm:flex-row sm:gap-2 sm:px-3.5 sm:pt-3.5 sm:pb-3 sm:text-[15px] ${tab === id ? 'border-brand-700 text-brand-700' : 'border-transparent text-ink-600 hover:text-ink-900'}`}>
      <Icon name={icon} size={side ? 19 : 18} />
      {side ? label : <><span className="max-w-full truncate sm:hidden">{short}</span><span className="max-sm:hidden">{label}</span></>}
    </button>
  );

  return (
    <div className="min-h-dvh">
      <StaffBar title="Administrator" subtitle="All counters"
        right={(
          <UserMenu name={session.user.name} role="Administrator">
            <MenuItem icon="key" onClick={() => setShowPassword(true)}>Change password</MenuItem>
            {SCREENS.map(([href, label, icon]) => <MenuItem key={href} icon={icon} href={href} newTab>{label}</MenuItem>)}
            <MenuSeparator />
            <MenuItem icon="log-out" danger onClick={() => { setStaffSession(null); navigate('/staff/login'); }}>Log out</MenuItem>
          </UserMenu>
        )}>
        <NavItem to="/staff" icon="layers">Staff view</NavItem>
      </StaffBar>

      <nav className="border-b border-ink-200 bg-white lg:hidden print:hidden" aria-label="Admin sections">
        <div className="safe-x no-scrollbar mx-auto grid max-w-7xl grid-cols-4 sm:flex sm:gap-1 sm:overflow-x-auto">{TABS.map(([id, label, icon, short]) => tabButton(id, label, icon, false, short))}</div>
      </nav>

      <div className="safe-x mx-auto max-w-7xl lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-8">
        <aside className="hidden py-7 lg:block print:hidden">
          <nav className="card sticky top-22.5 space-y-0.5 p-2" aria-label="Admin sections">
            {TABS.map(([id, label, icon]) => tabButton(id, label, icon, true))}
            <p className="over px-3 pt-4 pb-1.5 text-[11px] text-ink-400">Screens</p>
            {SCREENS.map(([href, label, icon]) => (
              <a key={href} href={href} target="_blank" rel="noreferrer"
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold text-ink-600 hover:bg-ink-50 hover:text-ink-900">
                <Icon name={icon} size={19} />{label}
              </a>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 space-y-6 py-6 sm:py-7">
          {notice && <p role="status" className="notice notice-info text-sm"><Icon name="check" size={18} /><span>{notice}</span></p>}
          {/* A new key per section, so switching sections fades in */}
          <div key={tab} className="space-y-6 motion-safe:animate-fade-in">
            {tab === 'reports' && <Reports />}
            {tab === 'services' && <Services />}
            {tab === 'staff' && <Staff />}
            {tab === 'settings' && <Settings onDirty={(d) => { unsaved.current = d; }} />}
          </div>
        </main>
      </div>

      {showPassword && <ChangePassword onClose={(msg) => { setShowPassword(false); if (msg) setNotice(msg); }} />}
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

const th = 'over bg-ink-50 px-5 py-3 text-left whitespace-nowrap text-ink-600';
const td = 'border-t border-ink-200 px-5 py-3.5';

/** Counter letter on dark green, as on the TV and the tickets. */
const Prefix = ({ children, size = 'size-7 text-[13px]' }) => (
  <span className={`flex shrink-0 items-center justify-center rounded-lg bg-brand-800 font-display font-extrabold text-gold-400 ${size}`}>{children}</span>
);

const Stars = ({ value, size = 14 }) => (
  <span className="flex text-gold-500" aria-label={`${value} of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => <Icon key={n} name="star" size={size} filled={n <= Math.round(value)} className={n <= Math.round(value) ? '' : 'text-ink-300'} />)}
  </span>
);

// ---------------- Reports ----------------

function Reports() {
  const [[from, to], setRange] = useState(RANGES.today);
  const [r, , error] = useAdmin(`/reports?from=${from}&to=${to}`);
  const fromInput = useRef(null);
  const pickFrom = () => { // "Custom" opens the From date picker
    const el = fromInput.current;
    el?.focus();
    try { el?.showPicker?.(); } catch { /* not supported: focus is enough */ }
  };
  const totals = r?.byService.reduce((a, s) => ({
    total: a.total + s.total, served: a.served + s.served, skipped: a.skipped + s.skipped,
  }), { total: 0, served: 0, skipped: 0 });
  const rated = r?.ratings?.reduce((a, x) => a + x.total, 0) ?? 0;
  const avgRating = rated ? (r.ratings.reduce((a, x) => a + x.rating * x.total, 0) / rated).toFixed(1) : null;
  const active = Object.keys(RANGES).find((k) => { const [f, t] = RANGES[k](); return f === from && t === to; }) ?? 'custom';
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
      <PageTitle title="Reports" sub={label} />

      <div className="card flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-3 print:hidden">
        <div className="flex w-full flex-wrap items-center gap-x-2.5 gap-y-3 sm:w-auto">
          {/* Equal columns with a sliding white pill; phones show "Week" and "Month" so every label fits */}
          <div className="relative grid w-full grid-cols-4 gap-1 rounded-xl bg-ink-100 p-1 sm:w-auto">
            <SegmentThumb index={PERIODS.findIndex(([k]) => k === active)} count={PERIODS.length} />
            {PERIODS.map(([k, l, short]) => (
              <button key={k} type="button" aria-pressed={active === k}
                onClick={() => (k === 'custom' ? pickFrom() : setRange(RANGES[k]()))}
                className={`relative min-w-0 cursor-pointer rounded-[9px] px-1 py-2 text-[13px] font-semibold whitespace-nowrap transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brand-700 focus-visible:outline-none sm:px-3.5 sm:text-sm ${active === k ? 'text-brand-700' : 'text-ink-600 hover:text-ink-900'}`}>
                <span className="sm:hidden">{short}</span><span className="max-sm:hidden">{l}</span>
              </button>
            ))}
          </div>
          {/* Phones: From and To side by side with small labels (one under the other on the narrowest phones); wider: "from to" in a row */}
          <div className="grid w-full grid-cols-2 gap-2 max-[22.5rem]:grid-cols-1 sm:flex sm:w-auto sm:items-center">
            <label className="min-w-0">
              <span className="mb-1 block text-xs font-semibold text-ink-600 sm:sr-only">From</span>
              <input ref={fromInput} type="date" value={from} max={to} onChange={(e) => setRange([e.target.value, to < e.target.value ? e.target.value : to])} className={`${input} min-w-0 px-2.5 sm:w-40 sm:px-3`} />
            </label>
            <span className="text-sm text-ink-600 max-sm:hidden" aria-hidden>to</span>
            <label className="min-w-0">
              <span className="mb-1 block text-xs font-semibold text-ink-600 sm:sr-only">To</span>
              <input type="date" value={to} min={from} onChange={(e) => setRange([from, e.target.value])} className={`${input} min-w-0 px-2.5 sm:w-40 sm:px-3`} />
            </label>
          </div>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          {r && <button type="button" onClick={exportCsv} className="btn btn-secondary btn-md"><Icon name="download" size={18} />Export CSV</button>}
          <button type="button" onClick={() => window.print()} className="btn btn-neutral btn-md"><Icon name="printer" size={18} />Print</button>
        </div>
      </div>

      <Msg error={error} />
      {r && (
        <>
          {/* Phones: 2 + 2 + 1 wide. Tablets: 3 then 2 wide. Large screens: 5 in a row. */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-6 sm:gap-4 xl:grid-cols-5">
            <Kpi icon="layers" label="Tickets" value={totals.total} className="sm:col-span-2 xl:col-span-1" />
            <Kpi icon="check" label={`Served (${pct(totals.served, totals.total)})`} value={totals.served} className="sm:col-span-2 xl:col-span-1" />
            <Kpi icon="skip" tone="warn" label="No-shows" value={totals.skipped} className="sm:col-span-2 xl:col-span-1" />
            <Kpi icon="clock" tone="warn" label="No-show rate" value={pct(totals.skipped, totals.total)} className="sm:col-span-3 xl:col-span-1" />
            <Kpi icon="star" tone="gold" label="Satisfaction" value={avgRating ?? '—'} className="col-span-2 sm:col-span-3 xl:col-span-1" />
          </div>

          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
            <HourChart hours={r.byHour} />

            <Card title="Client satisfaction" right={<span className="text-[13px] text-ink-600">{rated} rating{rated === 1 ? '' : 's'}</span>}>
              {rated === 0 ? <p className="text-ink-600">No ratings yet for this period.</p> : (
                <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
                  <div>
                    <p className="font-display text-[52px] leading-none font-extrabold tracking-tight">{avgRating}</p>
                    <div className="mt-2"><Stars value={Number(avgRating)} size={18} /></div>
                    <p className="mt-1.5 text-[13px] text-ink-600">out of 5</p>
                  </div>
                  <ul className="min-w-48 flex-1 space-y-2">
                    {[5, 4, 3, 2, 1].map((n) => {
                      const c = r.ratings.find((x) => x.rating === n)?.total ?? 0;
                      return (
                        <li key={n} className="flex items-center gap-2.5 text-[13px]">
                          <span className="flex w-8 shrink-0 items-center justify-end gap-1 text-ink-600 tabular-nums">{n}<Icon name="star" size={12} filled className="text-gold-500" /></span>
                          <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-ink-100">
                            <span className="block h-2.5 rounded-full bg-gold-400" style={{ width: `${(c / rated) * 100}%` }} />
                          </span>
                          <span className="w-8 text-right font-semibold tabular-nums">{c}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </Card>

            <Card title="By service" flush className="xl:col-span-2" right={<span className="text-[13px] text-ink-600">Avg wait is from taking a number to being called</span>}>
              <div className="overflow-x-auto">
                <table className="w-full text-[15px]">
                  <thead><tr>{['Service', 'Tickets', 'Served', 'No-shows', 'Priority', 'Avg wait', 'Rating'].map((h, i) => <th key={h} className={`${th} ${i && i !== 2 ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
                  <tbody className="tabular-nums">
                    {r.byService.map((s) => (
                      <tr key={s.id}>
                        <td className={`${td} min-w-44`}><span className="flex items-center gap-2.5"><Prefix>{s.prefix}</Prefix>{s.name}</span></td>
                        <td className={`${td} text-right`}>{s.total}</td>
                        <td className={td}>
                          <span className="flex items-center gap-2.5 whitespace-nowrap">
                            <span className="w-8 text-right">{s.served}</span>
                            <span className="h-2 w-20 overflow-hidden rounded-full bg-ink-100"><span className="block h-2 rounded-full bg-brand-700" style={{ width: pct(s.served, s.total) === '—' ? 0 : pct(s.served, s.total) }} /></span>
                            <span className="text-[13px] text-ink-600">{pct(s.served, s.total)}</span>
                          </span>
                        </td>
                        {[s.skipped, s.priority ?? 0].map((n, i) => <td key={i} className={`${td} text-right`}>{n}</td>)}
                        <td className={`${td} text-right whitespace-nowrap`}>{s.avg_wait_min != null ? `${s.avg_wait_min} min` : '—'}</td>
                        <td className={`${td} text-right whitespace-nowrap`}>{s.avg_rating != null ? <span className="inline-flex items-center gap-1">{Number(s.avg_rating).toFixed(1)}<Icon name="star" size={14} filled className="text-gold-500" /><span className="text-[13px] text-ink-600">({s.ratings})</span></span> : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-ink-200 px-5 py-3 text-[13px] text-ink-600">Moved, cancelled and time at the counter for each service are in the CSV export.</p>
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

            <Card title="Client comments" flush right={r.comments?.length > 0 && <span className="text-[13px] text-ink-600">{r.comments.length} comments</span>}>
              {!r.comments?.length ? <p className="px-5 py-6 text-ink-600">No comments for this period.</p> : (
                <ul className="max-h-105 divide-y divide-ink-200 overflow-y-auto">
                  {r.comments.map((c, i) => (
                    <li key={i} className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <Stars value={c.rating} />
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
const axisHour = (h, first) => (first || h === 12 ? fmtHour(h) : String(h % 12 || 12));

/** Tickets taken per hour as columns, with empty hours filled in; the busiest hour in gold. */
function HourChart({ hours }) {
  const byHour = new Map(hours.map((h) => [Number(h.hour), h.total]));
  const span = hours.length ? [Math.min(...byHour.keys()), Math.max(...byHour.keys())] : null;
  const cols = span ? Array.from({ length: span[1] - span[0] + 1 }, (_, i) => [span[0] + i, byHour.get(span[0] + i) ?? 0]) : [];
  const max = Math.max(1, ...cols.map(([, n]) => n));
  const peak = cols.find(([, n]) => n === max)?.[0];
  return (
    <Card title="Tickets by hour" right={peak != null && <span className="pill bg-gold-400 text-brand-900">Busiest {fmtHour(peak)}</span>}>
      {cols.length === 0 ? <p className="text-ink-600">No tickets in this period.</p> : (
        <div role="img" aria-label={cols.map(([h, n]) => `${fmtHour(h)}: ${n}`).join(', ')}>
          <div className="flex h-44 items-end gap-1.5 sm:gap-2.5">
            {cols.map(([h, n]) => (
              <div key={h} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[11px] font-semibold text-ink-600 tabular-nums sm:text-xs">{n || ''}</span>
                <span className={`block w-full max-w-11 rounded-t-md ${h === peak ? 'bg-gold-400' : 'bg-brand-700'}`} style={{ height: `${(n / max) * 100}%`, minHeight: n ? 4 : 0 }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-1.5 border-t border-ink-200 pt-2 sm:gap-2.5">
            {cols.map(([h], i) => <span key={h} className="min-w-0 flex-1 truncate text-center text-[11px] text-ink-600 sm:text-xs">{axisHour(h, i === 0)}</span>)}
          </div>
        </div>
      )}
    </Card>
  );
}

const KPI_TONE = {
  good: 'bg-brand-50 text-brand-700',
  warn: 'bg-warn-50 text-warn-700',
  gold: 'bg-gold-100 text-gold-500',
};

function Kpi({ icon, label, value, tone = 'good', className = '' }) {
  return (
    <div className={`card flex items-center gap-3 p-4 ${className}`}>
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${KPI_TONE[tone]}`}><Icon name={icon} size={20} filled={icon === 'star'} /></span>
      <div className="min-w-0">
        <p className="font-display text-[26px] leading-8 font-extrabold">{value}</p>
        <p className="text-[13px] leading-4 whitespace-nowrap text-ink-600">{label}</p>
      </div>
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
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        {services.map((s) => <ServiceCard key={s.id} s={s} run={run} />)}
      </div>
    </>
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
      title={<span className="flex items-center gap-3"><Prefix size="size-9 text-base">{s.prefix}</Prefix>{s.name}</span>}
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

/** Status shown for each account: disabled, or the window's open / on break / closed. */
function accountStatus(u) {
  if (!u.is_active) return ['Disabled', 'lock', 'bg-ink-100 text-ink-600'];
  if (u.role === 'admin') return ['Active', 'check-circle', 'bg-brand-50 text-brand-700'];
  if (u.window_status === 'break') return ['On break', 'coffee', 'bg-warn-50 text-warn-700'];
  if (u.window_status === 'closed') return ['Closed', 'lock', 'bg-ink-100 text-ink-600'];
  return ['Open', 'check-circle', 'bg-brand-50 text-brand-700'];
}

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

  const counter = (u) => (u.service_name ? [u.service_name, u.window_no && `Window ${u.window_no}`].filter(Boolean).join(', ') : u.role === 'admin' ? 'Any counter' : '—');
  const depts = (u) => (u.departments?.length
    ? <span className="flex flex-wrap gap-1">{u.departments.map((d) => <span key={d} title={d} className="rounded-md border border-ink-200 bg-white px-1.5 text-xs leading-5 font-semibold text-ink-900">{deptCode(d)}</span>)}</span>
    : <span className="text-ink-600">All</span>);
  const status = (u) => { const [l, icon, cls] = accountStatus(u); return <span className={`pill ${cls}`}><Icon name={icon} size={13} />{l}</span>; };
  const avatar = (u) => <span className={`flex size-9 shrink-0 items-center justify-center rounded-full font-display text-xs font-extrabold ${u.is_active ? 'bg-brand-50 text-brand-700' : 'bg-ink-100 text-ink-600'}`}>{initials(u.full_name)}</span>;
  const role = (u) => <span className={`rounded-md px-2 text-xs leading-5.5 font-bold ${u.role === 'admin' ? 'bg-brand-800 text-gold-400' : 'bg-ink-100 text-ink-900'}`}>{u.role === 'admin' ? 'Admin' : 'Staff'}</span>;
  const edit = (u) => (
    <button type="button" onClick={() => { setMsg({}); setEditing(u); }} aria-label={`Edit ${u.full_name}`}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-sm font-semibold text-brand-700 hover:bg-brand-50">
      <Icon name="pencil" size={14} />Edit
    </button>
  );

  return (
    <>
      <PageTitle title="Staff accounts" sub="Each person gets their own account. Disable accounts of staff who leave."
        right={<button onClick={() => { setMsg({}); setEditing('new'); }} className="btn btn-primary btn-md"><Icon name="user-plus" size={18} />New account</button>} />
      {!editing && <Msg {...msg} />}
      <section className="card overflow-hidden">
        <div className="border-b border-ink-200 px-5 py-4"><h2 className="font-display text-base font-bold">{users.length} accounts</h2></div>
        <table className="hidden w-full text-[15px] md:table">
          <thead><tr>{['Person', 'Role', 'Counter', 'Departments', 'Status', ''].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td className={td}>
                  <span className="flex items-center gap-3">{avatar(u)}
                    <span className="min-w-0"><b className={`block font-semibold ${u.is_active ? '' : 'text-ink-600'}`}>{u.full_name}</b><span className="text-[13px] text-ink-600">{u.username}</span></span>
                  </span>
                </td>
                <td className={td}>{role(u)}</td>
                <td className={`${td} ${u.service_name ? '' : 'text-ink-600'}`}>{counter(u)}</td>
                <td className={`${td} text-[13px]`}>{depts(u)}</td>
                <td className={`${td} whitespace-nowrap`}>{status(u)}</td>
                <td className={`${td} text-right`}>{edit(u)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="divide-y divide-ink-200 md:hidden">
          {users.map((u) => (
            <li key={u.id} className="flex items-start gap-3 px-4 py-4">
              {avatar(u)}
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="flex flex-wrap items-center gap-2"><b className={`font-semibold ${u.is_active ? '' : 'text-ink-600'}`}>{u.full_name}</b>{role(u)}</p>
                <p className="text-[13px] text-ink-600">{u.username}, {counter(u)}</p>
                <div className="flex flex-wrap items-center gap-2 text-[13px]">{status(u)}{u.departments?.length > 0 && depts(u)}</div>
              </div>
              {edit(u)}
            </li>
          ))}
        </ul>
      </section>
      {editing && (
        <UserPanel user={editing === 'new' ? null : editing} services={services ?? []} departments={settings?.departments ?? []}
          error={msg.error} onCancel={() => { setMsg({}); setEditing(null); }} run={run} />
      )}
    </>
  );
}

/** On/off switch (a checkbox underneath, for forms and screen readers). */
function Switch({ checked, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 cursor-pointer rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-brand-700 focus-visible:ring-offset-2 focus-visible:outline-none ${checked ? 'bg-brand-700' : 'bg-ink-300'}`}>
      <span className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow-card transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </button>
  );
}

/** Account form in a panel that slides in from the right (full screen on phones). */
function UserPanel({ user, services, departments, error, onCancel, run }) {
  const [f, setF] = useState({
    fullName: user?.full_name ?? '', username: user?.username ?? '', password: '',
    role: user?.role ?? 'staff', serviceId: user?.service_id ?? '', windowNo: user?.window_no ?? '', isActive: user?.is_active ?? true,
    departments: user?.departments ?? [],
  });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  const asksDept = services.find((s) => String(s.id) === String(f.serviceId))?.ask_department;
  const toggleDept = (d) => setF({ ...f, departments: f.departments.includes(d) ? f.departments.filter((x) => x !== d) : [...f.departments, d] });
  async function submit(e) {
    e.preventDefault();
    const body = {
      fullName: f.fullName, role: f.role,
      serviceId: f.serviceId ? Number(f.serviceId) : null, windowNo: f.windowNo ? Number(f.windowNo) : null,
      departments: asksDept ? f.departments : [],
      ...(f.password ? { password: f.password } : {}),
    };
    setBusy(true);
    if (user) await run(() => send(`/users/${user.id}`, 'PATCH', { ...body, isActive: f.isActive }), `${f.fullName} saved`);
    else await run(() => send('/users', 'POST', { ...body, username: f.username }), `${f.fullName} created`);
    setBusy(false);
  }
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-brand-900/50" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="user-panel-title"
        className="flex h-full w-full max-w-md flex-col bg-white shadow-raised">
        <div className="flex items-start justify-between gap-4 border-b border-ink-200 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-4">
          <div className="min-w-0">
            <h2 id="user-panel-title" className="truncate font-display text-[19px] font-bold">{user ? `Edit ${user.full_name}` : 'New account'}</h2>
            <p className="mt-0.5 text-[13px] text-ink-600">{user ? `Username ${user.username}` : 'They sign in with the username and password you set here.'}</p>
          </div>
          <button type="button" onClick={onCancel} aria-label="Close" className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-ink-100"><Icon name="x" /></button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {error && <Msg error={error} />}
          <label className={labelCls}>Full name<input required autoFocus className={input} value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></label>
          {!user && <label className={labelCls}>Username<input required autoCapitalize="none" className={input} value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></label>}
          <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-3">
            <label className={labelCls}>Role
              <select className={input} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
                <option value="staff">Staff</option><option value="admin">Administrator</option>
              </select>
            </label>
            <label className={labelCls}>Window<input type="number" min="1" max="99" className={input} value={f.windowNo} onChange={(e) => setF({ ...f, windowNo: e.target.value })} /></label>
          </div>
          <label className={labelCls}>Counter
            <select className={input} required={f.role === 'staff'} value={f.serviceId} onChange={(e) => setF({ ...f, serviceId: e.target.value })}>
              <option value="">{f.role === 'admin' ? 'None (any counter)' : 'Choose…'}</option>
              {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          {asksDept && (
            <fieldset>
              <legend className="text-sm font-semibold">Departments this window serves</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {departments.map((d) => {
                  const on = f.departments.includes(d);
                  return (
                    <label key={d} title={d} className={`flex cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] px-3.5 py-1.5 text-sm font-semibold has-focus-visible:ring-2 has-focus-visible:ring-brand-700 ${on ? 'border-brand-800 bg-brand-800 text-white' : 'border-ink-200 bg-white hover:border-ink-300'}`}>
                      <input type="checkbox" className="sr-only" checked={on} onChange={() => toggleDept(d)} />
                      {on && <Icon name="check" size={16} className="text-gold-400" strokeWidth={2.5} />}{deptCode(d)}
                    </label>
                  );
                })}
              </div>
              <p className="hint">None selected means all departments.</p>
            </fieldset>
          )}
          <label className={labelCls}>{user ? 'New password' : 'Password (8+ characters)'}
            <input type="password" minLength={8} required={!user} autoComplete="new-password" placeholder={user ? 'Leave blank to keep the current one' : ''}
              className={input} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          </label>
          {user && (
            <div className="flex items-center justify-between gap-4 rounded-xl border border-ink-200 px-4 py-3">
              <div><p className="text-sm font-semibold">Account active</p><p className="text-[13px] text-ink-600">Turn off for staff who leave</p></div>
              <Switch label="Account active" checked={f.isActive} onChange={(v) => setF({ ...f, isActive: v })} />
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-ink-200 px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <button type="button" onClick={onCancel} className="btn btn-neutral btn-md">Cancel</button>
          <button disabled={busy} className="btn btn-primary btn-md">{user ? 'Save changes' : 'Create account'}</button>
        </div>
      </form>
    </div>
  );
}

// ---------------- Settings ----------------

const fromServer = (s) => ({
  openTime: s.open_time.slice(0, 5), graceMinutes: s.grace_minutes, alertThreshold: s.alert_threshold, dataRetentionDays: s.data_retention_days,
  displayNotice: s.display_notice ?? '', priorityEnabled: !!s.priority_enabled, departments: s.departments ?? [],
});

/** Number with minus and plus buttons; the middle can also be typed in. */
function Stepper({ value, onChange, min, max, unit, label }) {
  const set = (n) => onChange(Math.min(max, Math.max(min, Number.isFinite(n) ? n : min)));
  const btn = 'flex size-10 cursor-pointer items-center justify-center text-brand-700 hover:bg-brand-50 disabled:cursor-default disabled:text-ink-300 disabled:hover:bg-transparent';
  return (
    <div className="flex shrink-0 items-center overflow-hidden rounded-xl border border-ink-200 bg-white">
      <button type="button" className={btn} disabled={value <= min} onClick={() => set(value - 1)} aria-label={`Less ${label}`}><Icon name="minus" size={16} /></button>
      <label className="flex items-baseline gap-1 border-x border-ink-200 px-2">
        <input type="number" inputMode="numeric" min={min} max={max} value={value} aria-label={label} onChange={(e) => set(Number(e.target.value))}
          className="h-10 w-10 [appearance:textfield] bg-transparent text-center font-display text-base font-bold focus:outline-none [&::-webkit-inner-spin-button]:appearance-none" />
        {unit && <span className="text-[13px] text-ink-600">{unit}</span>}
      </label>
      <button type="button" className={btn} disabled={value >= max} onClick={() => set(value + 1)} aria-label={`More ${label}`}><Icon name="plus" size={16} /></button>
    </div>
  );
}

function SettingRow({ title, sub, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0"><p className="font-semibold">{title}</p><p className="text-[13px] text-ink-600">{sub}</p></div>
      {children}
    </div>
  );
}

function Settings({ onDirty }) {
  const [s, reload, loadError] = useAdmin('/settings');
  const [f, setF] = useState(null);
  const [newDept, setNewDept] = useState('');
  const [msg, setMsg] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (s) setF(fromServer(s)); }, [s]);

  const saved = s ? fromServer(s) : null;
  const changed = f ? Object.keys(f).filter((k) => JSON.stringify(f[k]) !== JSON.stringify(saved[k])).length : 0;
  useEffect(() => {
    onDirty(changed > 0);
    if (!changed) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changed, onDirty]);

  if (!f) return <Msg error={loadError} />;
  async function save() {
    setBusy(true);
    try { await send('/settings', 'PATCH', f); setMsg({ ok: 'Settings saved. Screens use them right away.' }); await reload(); } catch (err) { setMsg({ error: err.message }); } finally { setBusy(false); }
  }
  const set = (k) => (v) => { setF({ ...f, [k]: v }); setMsg({}); };
  function addDept() {
    const d = newDept.trim().replace(/\s+-\s+/, ' - ');
    if (!d) return;
    if (!f.departments.some((x) => x.toLowerCase() === d.toLowerCase())) set('departments')([...f.departments, d]);
    setNewDept('');
  }

  return (
    <div className={changed ? 'pb-24' : ''}>
      <div className="space-y-6">
        <PageTitle title="Office settings" sub="Rules every screen follows. Numbers restart at 001 every day. Cutoff times are set per service." />
        <Msg {...msg} />
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
          <section className="card space-y-5 p-5">
            <h2 className="font-display text-base font-bold">Queue rules</h2>
            <SettingRow title="Grace period" sub="Minutes a called client has to arrive">
              <Stepper label="grace period minutes" min={1} max={60} unit="min" value={f.graceMinutes} onChange={set('graceMinutes')} />
            </SettingRow>
            <SettingRow title={'"Turn is near" alert'} sub="Places away when the phone alerts">
              <Stepper label="places before the alert" min={1} max={20} value={f.alertThreshold} onChange={set('alertThreshold')} />
            </SettingRow>
            <SettingRow title="Office opens" sub="First number of the day">
              <input type="time" aria-label="Office opens at" className={`${input} w-36`} value={f.openTime} onChange={(e) => set('openTime')(e.target.value)} />
            </SettingRow>
          </section>

          <section className="card space-y-4 p-5">
            <div className="flex items-center justify-between gap-4">
              <h2 className="flex items-center gap-2 font-display text-base font-bold"><Icon name="priority" size={18} className="text-gold-800" />Priority lane</h2>
              <Switch label="Priority lane" checked={f.priorityEnabled} onChange={set('priorityEnabled')} />
            </div>
            <p className="text-[13px] text-ink-600">
              <b className={`font-semibold ${f.priorityEnabled ? 'text-brand-700' : 'text-ink-900'}`}>{f.priorityEnabled ? 'On.' : 'Off.'}</b> Senior citizens, PWDs and pregnant women (RA 9994, RA 10754) can choose the priority lane when taking a number and are served before the regular line. Staff can move anyone back to the regular line.
            </p>
            <h2 className="border-t border-ink-200 pt-4 font-display text-base font-bold">Privacy</h2>
            <SettingRow title="Delete client details after" sub="Names, IDs and numbers (RA 10173). Counts stay for reports.">
              <Stepper label="days to keep client details" min={1} max={365} unit="days" value={f.dataRetentionDays} onChange={set('dataRetentionDays')} />
            </SettingRow>
          </section>

          <section className="card space-y-3 p-5">
            <h2 className="font-display text-base font-bold">Notice on the TV</h2>
            <input maxLength={200} aria-label="Notice on the TV display" placeholder="e.g. Please have your ID ready." className={input} value={f.displayNotice} onChange={(e) => set('displayNotice')(e.target.value)} />
            <div className="overflow-hidden rounded-xl border border-ink-200" aria-hidden="true">
              <div className="h-3 border-b-2 border-gold-400 bg-brand-800" />
              <div className="grid grid-cols-4 gap-1.5 bg-ink-50 p-2.5">{[0, 1, 2, 3].map((i) => <span key={i} className="h-8 rounded-md bg-white shadow-card" />)}</div>
              <p className="flex min-h-10 items-center gap-2.5 bg-brand-900 px-3.5 py-2 text-sm text-white">
                {f.displayNotice && <Icon name="volume" size={16} className="text-gold-400" />}<span className="truncate">{f.displayNotice || <span className="text-white/50">No notice</span>}</span>
              </p>
            </div>
            <p className="text-[13px] text-ink-600">Preview of the bottom of the TV display. {200 - f.displayNotice.length} characters left.</p>
          </section>

          <section className="card space-y-3 p-5">
            <div>
              <h2 className="font-display text-base font-bold">Departments</h2>
              <p className="text-[13px] text-ink-600">Asked when taking an Assessment number</p>
            </div>
            {f.departments.length === 0 ? <p className="text-sm text-ink-600">No departments yet.</p> : (
              <ul className="flex flex-wrap gap-2">
                {f.departments.map((d) => {
                  const [code, ...rest] = d.split(' - ');
                  return (
                    <li key={d} className="flex max-w-full items-center gap-1.5 rounded-full border border-ink-200 bg-white py-1 pr-1 pl-3 text-sm">
                      <b className="font-semibold">{code}</b>{rest.length > 0 && <span className="truncate text-ink-600">{rest.join(' - ')}</span>}
                      <button type="button" onClick={() => set('departments')(f.departments.filter((x) => x !== d))} aria-label={`Remove ${d}`}
                        className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-600 hover:bg-danger-50 hover:text-danger-600"><Icon name="x" size={14} /></button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="flex gap-2">
              <input className={`${input} min-w-0 flex-1`} aria-label="New department" placeholder='e.g. "SLAW - School of Law"' value={newDept}
                onChange={(e) => setNewDept(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addDept(); } }} />
              <button type="button" onClick={addDept} disabled={!newDept.trim()} className="btn btn-secondary btn-md"><Icon name="plus" size={18} />Add</button>
            </div>
            <p className="text-[13px] text-ink-600">Write the code, a dash, then the full name.</p>
          </section>
        </div>
      </div>

      {changed > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t-[3px] border-gold-400 bg-brand-900 text-white shadow-raised">
          <div className="safe-x mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <p className="flex items-center gap-2.5 text-sm font-semibold"><Icon name="sliders" size={18} className="text-gold-400" />You changed {changed} setting{changed === 1 ? '' : 's'}</p>
            <div className="flex flex-1 justify-end gap-2 sm:flex-none">
              <button type="button" onClick={() => { setF(saved); setMsg({}); }} className="btn btn-md flex-1 text-white ring-[1.5px] ring-white/40 ring-inset hover:bg-white/10 sm:flex-none">Discard</button>
              <button type="button" disabled={busy} onClick={save} className="btn btn-accent btn-md flex-1 sm:flex-none">{busy ? 'Saving…' : 'Save settings'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
