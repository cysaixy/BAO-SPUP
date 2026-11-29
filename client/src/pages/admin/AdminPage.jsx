import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api, setStaffSession, staffSession } from '../../api.js';
import { BrandHeader } from '../../components/Brand.jsx';

const TABS = [['reports', 'Reports'], ['services', 'Services'], ['staff', 'Staff accounts'], ['settings', 'Office settings']];
const input = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none';
const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time

export default function AdminPage() {
  const navigate = useNavigate();
  const session = staffSession();
  const [tab, setTab] = useState(() => window.location.hash.slice(1) || 'reports');
  if (!session) return <Navigate to="/staff/login" replace />;
  if (session.user.role !== 'admin') return <Navigate to="/staff" replace />;

  const go = (t) => { setTab(t); window.history.replaceState(null, '', `#${t}`); };
  return (
    <>
      <BrandHeader wide title="Administrator" subtitle={session.user.name}
        right={
          <div className="flex items-center gap-3">
            <Link to="/staff" className="rounded-lg bg-gold-400 px-3 py-1.5 text-sm font-semibold text-brand-900">Counter</Link>
            <a href="/help#admin" target="_blank" className="text-sm text-gold-300 underline">Help</a>
            <button onClick={() => { setStaffSession(null); navigate('/staff/login'); }} className="text-sm text-brand-100 underline">Log out</button>
          </div>
        } />
      <main className="mx-auto max-w-5xl p-5">
        <nav className="mb-5 flex flex-wrap gap-2">
          {TABS.map(([id, label]) => (
            <button key={id} onClick={() => go(id)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ${tab === id ? 'bg-brand-800 text-white' : 'border border-brand-700 text-brand-800'}`}>
              {label}
            </button>
          ))}
        </nav>
        {tab === 'reports' && <Reports />}
        {tab === 'services' && <Services />}
        {tab === 'staff' && <Staff />}
        {tab === 'settings' && <Settings />}
      </main>
    </>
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
  if (error) return <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>;
  if (ok) return <p className="mb-3 rounded-lg bg-brand-50 p-3 text-sm text-brand-800">{ok}</p>;
  return null;
}

function Card({ title, children, right }) {
  return (
    <section className="mb-5 rounded-2xl border-t-4 border-gold-400 bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold text-brand-600">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

// ---------------- Reports ----------------

function Reports() {
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [r, , error] = useAdmin(`/reports?from=${from}&to=${to}`);
  const totals = r?.byService.reduce((a, s) => ({
    total: a.total + s.total, served: a.served + s.served, skipped: a.skipped + s.skipped,
  }), { total: 0, served: 0, skipped: 0 });
  const rated = r?.ratings.reduce((a, x) => a + x.total, 0) ?? 0;
  const avgRating = rated ? (r.ratings.reduce((a, x) => a + x.rating * x.total, 0) / rated).toFixed(1) : null;
  const maxHour = Math.max(1, ...(r?.byHour.map((h) => h.total) ?? [1]));

  function exportCsv() {
    const rows = [['Service', 'Total', 'Served', 'Skipped (no-show)', 'Transferred', 'Cancelled', 'Still waiting', 'Priority', 'Avg wait (min)', 'Avg service (min)', 'Ratings', 'Avg rating (1-5)'],
      ...r.byService.map((s) => [s.name, s.total, s.served, s.skipped, s.transferred, s.cancelled, s.still_waiting, s.priority,
        s.avg_wait_min ?? '', s.avg_service_min ?? '', s.ratings, s.avg_rating ?? '']),
      ...(r.byDepartment.length ? [[], ['Department (Assessment)', 'Total', 'Served', 'Avg wait (min)'],
        ...r.byDepartment.map((d) => [d.department, d.total, d.served, d.avg_wait_min ?? ''])] : [])];
    const csv = rows.map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `bao-report-${from}${to !== from ? `-to-${to}` : ''}.csv`;
    a.click();
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="text-sm">From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={input} /></label>
        <label className="text-sm">To<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={input} /></label>
        <button onClick={() => { setFrom(today()); setTo(today()); }} className="rounded-lg border px-3 py-2 text-sm">Today</button>
        {r && <button onClick={exportCsv} className="rounded-lg bg-brand-800 px-3 py-2 text-sm font-semibold text-white">Download CSV</button>}
        <button onClick={() => window.print()} className="rounded-lg border px-3 py-2 text-sm">Print</button>
      </div>
      <Msg error={error} />
      {r && (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Kpi label="Tickets" value={totals.total} />
            <Kpi label="Served" value={totals.served} />
            <Kpi label="No-shows (skipped)" value={totals.skipped} />
            <Kpi label="No-show rate" value={totals.total ? `${Math.round((totals.skipped / totals.total) * 100)}%` : '—'} />
            <Kpi label={`Satisfaction (${rated} rating${rated === 1 ? '' : 's'})`} value={avgRating ? `${avgRating} / 5` : '—'} />
          </div>

          <Card title="By service">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead><tr className="bg-brand-800 text-white">
                  {['Service', 'Total', 'Served', 'No-show', 'Transferred', 'Cancelled', 'Waiting', 'Priority', 'Avg wait', 'Avg service', 'Rating'].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}
                </tr></thead>
                <tbody>
                  {r.byService.map((s) => (
                    <tr key={s.id} className="border-b">
                      <td className="px-3 py-2 font-medium">{s.prefix} · {s.name}</td>
                      <td className="px-3 py-2">{s.total}</td><td className="px-3 py-2">{s.served}</td>
                      <td className="px-3 py-2">{s.skipped}</td><td className="px-3 py-2">{s.transferred}</td>
                      <td className="px-3 py-2">{s.cancelled}</td><td className="px-3 py-2">{s.still_waiting}</td>
                      <td className="px-3 py-2">{s.priority}</td>
                      <td className="px-3 py-2">{s.avg_wait_min != null ? `${s.avg_wait_min} min` : '—'}</td>
                      <td className="px-3 py-2">{s.avg_service_min != null ? `${s.avg_service_min} min` : '—'}</td>
                      <td className="px-3 py-2">{s.avg_rating != null ? `${Number(s.avg_rating).toFixed(1)} ★ (${s.ratings})` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-slate-500">Avg wait = time from taking a number to being called. Avg service = time at the counter.</p>
          </Card>

          <div className="grid gap-5 md:grid-cols-2">
            <Card title="Busiest hours (tickets taken)">
              {r.byHour.length === 0 ? <p className="text-sm text-slate-500">No tickets in this period.</p> : (
                <ul className="space-y-1.5">
                  {r.byHour.map((h) => (
                    <li key={h.hour} className="flex items-center gap-2 text-sm">
                      <span className="w-14 shrink-0 text-right tabular-nums text-slate-600">{fmtHour(h.hour)}</span>
                      <span className="h-4 rounded bg-brand-600" style={{ width: `${(h.total / maxHour) * 75}%` }} />
                      <span className="tabular-nums">{h.total}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="By transaction">
              <SimpleTable head={['Service', 'Transaction', 'Tickets']} rows={r.byTransactionType.map((t) => [t.service, t.transaction_type, t.total])} />
            </Card>
          </div>
          <Card title="By staff member">
            <SimpleTable head={['Staff', 'Window', 'Served', 'Avg service']}
              rows={r.byStaff.map((s) => [s.staff, s.window_no ?? '—', s.served, s.avg_service_min != null ? `${s.avg_service_min} min` : '—'])} />
          </Card>
          <div className="grid gap-5 md:grid-cols-2">
            <Card title="Assessment by department">
              <SimpleTable head={['Department', 'Tickets', 'Served', 'Avg wait']}
                rows={r.byDepartment.map((d) => [d.department, d.total, d.served, d.avg_wait_min != null ? `${d.avg_wait_min} min` : '—'])} />
            </Card>
            <Card title="Client satisfaction">
              {rated === 0 ? <p className="text-sm text-slate-500">No ratings yet for this period.</p> : (
                <ul className="space-y-1.5">
                  {[5, 4, 3, 2, 1].map((n) => {
                    const c = r.ratings.find((x) => x.rating === n)?.total ?? 0;
                    return (
                      <li key={n} className="flex items-center gap-2 text-sm">
                        <span className="w-10 shrink-0 text-right text-gold-700">{n} ★</span>
                        <span className="h-4 rounded bg-gold-400" style={{ width: `${(c / rated) * 75}%` }} />
                        <span className="tabular-nums">{c}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
          <Card title="Client comments">
            {r.comments.length === 0 ? <p className="text-sm text-slate-500">No comments for this period.</p> : (
              <ul className="divide-y text-sm">
                {r.comments.map((c, i) => (
                  <li key={i} className="py-2">
                    <span className="mr-2 text-gold-700">{'★'.repeat(c.rating)}</span>
                    <span className="text-xs text-slate-500">{c.service} · {new Date(c.rated_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
                    <p className="mt-0.5 text-slate-800">{c.feedback}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </>
  );
}

const fmtHour = (h) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

function Kpi({ label, value }) {
  return (
    <div className="rounded-xl border-l-4 border-gold-400 bg-white p-4 shadow-sm">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="font-display text-3xl font-extrabold text-brand-800">{value}</p>
    </div>
  );
}

function SimpleTable({ head, rows }) {
  if (!rows.length) return <p className="text-sm text-slate-500">Nothing yet for this period.</p>;
  return (
    <table className="w-full text-left text-sm">
      <thead><tr className="border-b-2 border-brand-700">{head.map((h) => <th key={h} className="px-2 py-1.5">{h}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i} className="border-b">{row.map((c, j) => <td key={j} className="px-2 py-1.5">{c}</td>)}</tr>)}</tbody>
    </table>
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
      <Msg {...msg} />
      {services.map((s) => <ServiceCard key={s.id} s={s} run={run} />)}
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
    <Card title={`${s.prefix} · ${s.name}`}
      right={<span className={`rounded-full px-3 py-0.5 text-xs font-semibold ${s.is_active ? 'bg-brand-100 text-brand-800' : 'bg-slate-200 text-slate-600'}`}>{s.is_active ? 'Open' : 'Closed'}</span>}>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run(() => send(`/services/${s.id}`, 'PATCH', f), `${f.name} saved`); }}>
        <label className="text-sm">Name<input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="text-sm">Cutoff time (stop taking numbers)<input type="time" className={input} value={f.cutoffTime} onChange={(e) => setF({ ...f, cutoffTime: e.target.value })} /></label>
        <label className="text-sm sm:col-span-2">Description shown to clients<input className={input} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        <label className="text-sm">Usual minutes per client (used until today's real average is known)
          <input type="number" min="0.5" step="0.5" className={input} value={f.avgServiceMinutes} onChange={(e) => setF({ ...f, avgServiceMinutes: Number(e.target.value) })} />
        </label>
        <div className="flex flex-col justify-end gap-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> Open today (shown on the TV and to staff)</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.publicKiosk} onChange={(e) => setF({ ...f, publicKiosk: e.target.checked })} /> Clients can take numbers by QR (off = walk-in at the counter only)</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.askDepartment} onChange={(e) => setF({ ...f, askDepartment: e.target.checked })} /> Ask clients for their department (Assessment)</label>
        </div>
        <button className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white sm:col-span-2 sm:justify-self-start">Save service</button>
      </form>
      <div className="mt-5 border-t pt-4">
        <p className="mb-2 text-sm font-semibold text-brand-900">Transactions</p>
        <ul className="mb-3 flex flex-wrap gap-2">
          {s.transaction_types.map((t) => (
            <li key={t.id}>
              <button title={t.isActive ? 'Click to hide' : 'Click to show again'}
                onClick={() => run(() => send(`/transaction-types/${t.id}`, 'PATCH', { isActive: !t.isActive }), `${t.name} ${t.isActive ? 'hidden' : 'shown'}`)}
                className={`rounded-full border px-3 py-1 text-xs ${t.isActive ? 'border-brand-600 text-brand-800' : 'border-slate-300 text-slate-400 line-through'}`}>
                {t.name}
              </button>
            </li>
          ))}
        </ul>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (newType.trim()) run(() => send(`/services/${s.id}/transaction-types`, 'POST', { name: newType }), `${newType} added`).then(() => setNewType('')); }}>
          <input className={`${input} max-w-xs`} placeholder="New transaction, e.g. Graduation fee" value={newType} onChange={(e) => setNewType(e.target.value)} />
          <button className="rounded-lg border border-brand-700 px-3 text-sm font-semibold text-brand-800">Add</button>
        </form>
        <p className="mt-1 text-xs text-slate-500">Click a transaction to hide it from clients (or show it again).</p>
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
      <Msg {...msg} />
      <Card title="Staff accounts" right={<button onClick={() => setEditing('new')} className="rounded-lg bg-brand-800 px-3 py-1.5 text-sm font-semibold text-white">+ New account</button>}>
        {editing && <UserForm user={editing === 'new' ? null : editing} services={services ?? []} departments={settings?.departments ?? []} onCancel={() => setEditing(null)} run={run} />}
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b-2 border-brand-700">{['Name', 'Username', 'Role', 'Service', 'Window', 'Departments', 'Status', ''].map((h) => <th key={h} className="px-2 py-1.5">{h}</th>)}</tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={`border-b ${u.is_active ? '' : 'text-slate-400'}`}>
                <td className="px-2 py-1.5 font-medium">{u.full_name}</td>
                <td className="px-2 py-1.5">{u.username}</td>
                <td className="px-2 py-1.5 capitalize">{u.role}</td>
                <td className="px-2 py-1.5">{u.service_name ?? '—'}</td>
                <td className="px-2 py-1.5">{u.window_no ?? '—'}</td>
                <td className="px-2 py-1.5 text-xs">{u.departments?.length ? u.departments.map((d) => d.split(' - ')[0]).join(', ') : '—'}</td>
                <td className="px-2 py-1.5">{!u.is_active ? 'Disabled' : u.window_status === 'open' ? 'Active' : `Active · ${u.window_status === 'break' ? 'on break' : 'closed'}`}</td>
                <td className="px-2 py-1.5 text-right">
                  <button onClick={() => setEditing(u)} className="text-brand-700 underline">Edit</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-slate-500">Disable accounts of staff who leave instead of sharing passwords. Each person should have their own account.</p>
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
    <form onSubmit={submit} className="mb-5 grid gap-3 rounded-xl bg-brand-50 p-4 sm:grid-cols-3">
      <label className="text-sm">Full name<input required className={input} value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></label>
      <label className="text-sm">Username<input required disabled={!!user} className={input} value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></label>
      <label className="text-sm">{user ? 'New password (leave blank to keep)' : 'Password (8+ characters)'}
        <input type="password" minLength={8} required={!user} autoComplete="new-password" className={input} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
      </label>
      <label className="text-sm">Role
        <select className={input} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
          <option value="staff">Staff</option><option value="admin">Administrator</option>
        </select>
      </label>
      <label className="text-sm">Service
        <select className={input} required={f.role === 'staff'} value={f.serviceId} onChange={(e) => setF({ ...f, serviceId: e.target.value })}>
          <option value="">{f.role === 'admin' ? 'None (any service)' : 'Choose…'}</option>
          {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <label className="text-sm">Window no.<input type="number" min="1" max="99" className={input} value={f.windowNo} onChange={(e) => setF({ ...f, windowNo: e.target.value })} /></label>
      {asksDept && (
        <fieldset className="text-sm sm:col-span-3">
          <legend className="mb-1">Departments this window serves (none ticked = all departments)</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {departments.map((d) => (
              <label key={d} className="flex items-center gap-1.5"><input type="checkbox" checked={f.departments.includes(d)} onChange={() => toggleDept(d)} /> {d}</label>
            ))}
          </div>
        </fieldset>
      )}
      {user && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> Account active</label>}
      <div className="flex gap-2 sm:col-span-3">
        <button className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white">{user ? 'Save' : 'Create account'}</button>
        <button type="button" onClick={onCancel} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
      </div>
    </form>
  );
}

// ---------------- Settings ----------------

function Settings() {
  const [s, reload, loadError] = useAdmin('/settings');
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState({});
  useEffect(() => {
    if (s) setF({ openTime: s.open_time.slice(0, 5), graceMinutes: s.grace_minutes, alertThreshold: s.alert_threshold, dataRetentionDays: s.data_retention_days, displayNotice: s.display_notice,
      priorityEnabled: s.priority_enabled, departmentsText: s.departments.join('\n') });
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
      <Msg {...msg} />
      <Card title="Office rules">
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm">Office opens at<input type="time" className={input} value={f.openTime} onChange={(e) => setF({ ...f, openTime: e.target.value })} /></label>
          <label className="text-sm">Grace period before skipping (minutes)<input type="number" min="1" max="60" className={input} value={f.graceMinutes} onChange={num('graceMinutes')} /></label>
          <label className="text-sm">Send "your turn is near" alert when this many places away<input type="number" min="1" max="20" className={input} value={f.alertThreshold} onChange={num('alertThreshold')} /></label>
          <label className="text-sm">Delete client names, IDs and numbers after (days) — RA 10173<input type="number" min="1" max="365" className={input} value={f.dataRetentionDays} onChange={num('dataRetentionDays')} /></label>
          <label className="text-sm sm:col-span-2">Notice on the TV display<input maxLength={200} className={input} value={f.displayNotice} onChange={(e) => setF({ ...f, displayNotice: e.target.value })} /></label>
          <label className="flex items-start gap-2 rounded-lg bg-gold-100 p-3 text-sm sm:col-span-2">
            <input type="checkbox" className="mt-0.5" checked={f.priorityEnabled} onChange={(e) => setF({ ...f, priorityEnabled: e.target.checked })} />
            <span><b>Priority lane</b> for senior citizens, PWDs and pregnant women (RA 9994, RA 10754). When on, clients can tick
              "priority" when taking a number and are served before the regular line. Staff can move anyone back to the regular line.</span>
          </label>
          <label className="text-sm sm:col-span-2">Departments (one per line), asked when taking an Assessment number
            <textarea rows={7} className={input} value={f.departmentsText} onChange={(e) => setF({ ...f, departmentsText: e.target.value })} />
          </label>
          <button className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white sm:justify-self-start">Save settings</button>
        </form>
        <p className="mt-3 text-xs text-slate-500">Cutoff times are set per service, on the Services tab. Numbers restart at 001 every day automatically.</p>
      </Card>
      <Card title="Screens and poster">
        <ul className="space-y-1 text-sm">
          <li><a className="text-brand-700 underline" href="/display" target="_blank">TV "Now Serving" display</a>: open on the BAO TV in full screen (F11).</li>
          <li><a className="text-brand-700 underline" href="/qr" target="_blank">QR poster</a>: print and post at the BAO entrance.</li>
        </ul>
      </Card>
    </>
  );
}
