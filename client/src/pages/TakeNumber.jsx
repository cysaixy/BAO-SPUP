import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, saveTicket, savedTickets } from '../api.js';
import { AppBar, BrandFooter, HelpLink } from '../components/Brand.jsx';
import Icon from '../components/Icon.jsx';
import { mobileOnly, nameOnly } from '../inputs.js';
import { useLive } from '../live.js';

const CLIENT_TYPES = [
  { value: 'student', label: 'Student / Parent', idLabel: 'Student ID', idHint: 'Staff use this to find your account.' },
  { value: 'employee', label: 'Employee', idLabel: 'Employee ID', idHint: 'Your SPUP employee number.' },
  { value: 'visitor', label: 'Visitor', idLabel: null },
];

/** "16:30:00" → "4:30 PM" */
const clock = (t) => {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

export default function TakeNumber() {
  const navigate = useNavigate();
  const [services, setServices] = useState(null);
  const [waiting, setWaiting] = useState({}); // serviceId → people waiting
  const [office, setOffice] = useState({ priorityEnabled: false, departments: [] });
  const [form, setForm] = useState({ clientType: 'student', serviceId: '', transactionTypeId: '', department: '', clientName: '', clientIdNo: '', contactNo: '', isPriority: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = savedTickets();

  const loadWaiting = useCallback(() => api('/queue/now-serving')
    .then((d) => setWaiting(Object.fromEntries(d.services.map((s) => [s.serviceId, s.waiting]))))
    .catch(() => {}), []);
  const connected = useLive({ display: true }, () => loadWaiting());

  useEffect(() => {
    api('/services').then(setServices).catch((e) => setError(e.message));
    api('/queue/settings').then(setOffice).catch(() => {});
  }, []);
  useEffect(() => {
    loadWaiting();
    const id = setInterval(loadWaiting, connected ? 60_000 : 20_000);
    return () => clearInterval(id);
  }, [loadWaiting, connected]);

  // `clean` drops characters a field doesn't allow (letters only in the name, digits only in the mobile number)
  const set = (k, clean = (v) => v) => (e) => {
    const v = clean(e.target.value);
    setForm((f) => ({ ...f, [k]: v }));
  };
  const type = CLIENT_TYPES.find((t) => t.value === form.clientType);
  const service = services?.find((s) => String(s.id) === form.serviceId);
  const totalWaiting = (services ?? []).reduce((n, s) => n + (waiting[s.id] ?? 0), 0);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const body = { ...form, department: service?.ask_department ? form.department : '', isPriority: office.priorityEnabled && form.isPriority };
      const ticket = await api('/tickets', { method: 'POST', body });
      saveTicket(ticket.code);
      navigate(`/t/${ticket.code}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <AppBar />
      <form onSubmit={submit} className="mx-auto max-w-md">
        <div className="space-y-7 px-4 pt-6 pb-8">
          <div>
            <p className="over text-gold-800">BAO queue</p>
            <h1 className="mt-1.5 font-display text-[28px] leading-8.5 font-extrabold tracking-tight text-brand-700">Take a number</h1>
            <p className="mt-2 text-[17px] leading-6.5 text-ink-600">
              Get your number here, then wait anywhere on campus. We'll alert you when it's almost your turn.
            </p>
          </div>

          {mine.length > 0 && (
            <div className="card divide-y divide-ink-200 overflow-hidden">
              {mine.map((c) => (
                <Link key={c} to={`/t/${c}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-brand-50">
                  <span className="flex size-10 items-center justify-center rounded-full bg-gold-100 text-gold-800"><Icon name="clock" /></span>
                  <span className="flex-1"><b className="block font-semibold">You already have a number</b><span className="text-[13px] text-ink-600">Open it to see your place in line</span></span>
                  <Icon name="chevron-right" className="text-ink-400" />
                </Link>
              ))}
            </div>
          )}

          <div className="card flex items-center gap-4 px-4 py-3.5">
            <div className="flex flex-1 items-center gap-2.5">
              <span className={connected ? 'live-dot' : 'size-2.5 shrink-0 rounded-full bg-ink-400'} />
              <div><p className="font-semibold">{connected ? 'Live queue' : 'Queue'}</p><p className="text-[13px] leading-4.5 text-ink-600">{connected ? 'Updates by itself' : 'Refreshes every few seconds'}</p></div>
            </div>
            <span className="w-px self-stretch bg-ink-200" />
            <div className="flex flex-1 items-center gap-2.5">
              <Icon name="users" className="text-brand-700" />
              <div><p className="font-semibold">{totalWaiting} waiting</p><p className="text-[13px] leading-4.5 text-ink-600">at {services?.length ?? 0} counters</p></div>
            </div>
          </div>

          <fieldset>
            <legend className="section-title">I am a</legend>
            <div className="flex gap-1 rounded-xl bg-ink-100 p-1">
              {CLIENT_TYPES.map((t) => {
                const on = form.clientType === t.value;
                return (
                  <label key={t.value} className={`flex-auto cursor-pointer rounded-[10px] px-2 py-2.5 text-center text-sm font-semibold whitespace-nowrap has-focus-visible:ring-2 has-focus-visible:ring-brand-700 ${on ? 'bg-white text-brand-700 shadow-card' : 'text-ink-600 hover:text-ink-900'}`}>
                    <input type="radio" name="clientType" value={t.value} checked={on} onChange={set('clientType')} className="sr-only" />
                    {t.label}
                  </label>
                );
              })}
            </div>
            {form.clientType === 'visitor' && <p className="hint">Visitors and suppliers give a mobile number instead of an ID.</p>}
          </fieldset>

          <fieldset>
            <legend className="section-title">Which counter?</legend>
            {!services && !error && <p className="text-ink-600">Loading counters…</p>}
            <div className="space-y-2">
              {services?.map((s) => {
                const on = String(s.id) === form.serviceId;
                const until = clock(s.cutoff_time);
                return (
                  <label key={s.id} className={`flex cursor-pointer items-center gap-3.5 rounded-2xl border-2 px-4 py-3.5 transition-colors has-focus-visible:ring-4 has-focus-visible:ring-brand-700/20 ${on ? 'border-brand-700 bg-brand-50' : 'border-ink-200 bg-white hover:border-ink-300'}`}>
                    <input type="radio" name="serviceId" value={s.id} required checked={on} className="sr-only"
                      onChange={() => setForm((f) => ({ ...f, serviceId: String(s.id), transactionTypeId: '' }))} />
                    <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl font-display text-xl font-extrabold ${on ? 'bg-brand-800 text-gold-400' : 'bg-ink-100 text-brand-700'}`}>{s.prefix}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-base leading-5.5 font-bold">{s.name}</span>
                      {s.description && <span className="block text-[13px] leading-4.5 text-ink-600">{s.description}</span>}
                      <span className="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[13px] leading-4.5">
                        <span className="flex items-center gap-1 font-semibold text-brand-700"><Icon name="users" size={14} />{waiting[s.id] ?? 0} waiting</span>
                        {until && <span className="flex items-center gap-1 font-medium text-ink-600"><Icon name="clock" size={14} />Until {until}</span>}
                      </span>
                    </span>
                    <span className={`flex size-6 shrink-0 items-center justify-center rounded-full ${on ? 'bg-brand-700 text-white' : 'border-2 border-ink-400'}`}>
                      {on && <Icon name="check" size={16} strokeWidth={2.5} />}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {service?.transaction_types.length > 0 && (
            <fieldset>
              <legend className="section-title">What do you need?</legend>
              <p className="-mt-1.5 mb-3 text-[13px] text-ink-600">Choose one for {service.name}.</p>
              <div className="grid grid-cols-2 gap-2.5">
                {service.transaction_types.map((t) => {
                  const on = String(t.id) === form.transactionTypeId;
                  return (
                    <label key={t.id} className={`relative flex min-h-16 cursor-pointer items-center gap-2.5 rounded-2xl border-2 py-3 pr-3 pl-3.5 transition-colors has-focus-visible:ring-4 has-focus-visible:ring-brand-700/20 ${on ? 'border-brand-700 bg-brand-50' : 'border-ink-200 bg-white hover:border-ink-300'}`}>
                      <input type="radio" name="transactionTypeId" value={t.id} required checked={on} onChange={set('transactionTypeId')} className="sr-only" />
                      <span className={`min-w-0 flex-1 text-[15px] leading-5 font-semibold ${on ? 'text-brand-800' : 'text-ink-900'}`}>{t.name}</span>
                      <span className={`flex size-5.5 shrink-0 items-center justify-center rounded-full ${on ? 'bg-brand-700 text-white' : 'border-2 border-ink-300'}`}>
                        {on && <Icon name="check" size={14} strokeWidth={3} />}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          {service?.ask_department && (
            <label className="block">
              <span className="section-title block">Your school or department</span>
              <span className="relative block">
                <select required value={form.department} onChange={set('department')} className="input appearance-none pr-11">
                  <option value="">Choose your department…</option>
                  {office.departments.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
                <Icon name="chevron-down" className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-ink-600" />
              </span>
              <span className="hint block">Some Assessment windows serve only certain departments.</span>
            </label>
          )}

          <fieldset className="space-y-4">
            <legend className="section-title">Your details</legend>
            <label className="block">
              <span className="field-label">Full name</span>
              <input required value={form.clientName} onChange={set('clientName', nameOnly)} className="input" autoComplete="name" autoCapitalize="words"
                pattern=".*\p{L}.*" title="Letters only, like Juan Dela Cruz" placeholder="e.g. Juan Dela Cruz" />
            </label>
            {type.idLabel ? (
              <label className="block">
                <span className="field-label">{type.idLabel}</span>
                <input required value={form.clientIdNo} onChange={set('clientIdNo')} className="input" placeholder="e.g. 2021-00123" />
                <span className="hint block">{type.idHint}</span>
              </label>
            ) : (
              <label className="block">
                <span className="field-label">Mobile number</span>
                <input required type="tel" inputMode="numeric" value={form.contactNo} onChange={set('contactNo', mobileOnly)} className="input" autoComplete="tel"
                  pattern="09[0-9]{9}" title="11 digits starting with 09, like 09171234567" placeholder="e.g. 09171234567" />
                <span className="hint block">11 digits, starting with 09. Staff call this number if they need to reach you.</span>
              </label>
            )}
          </fieldset>

          {office.priorityEnabled && (
            <label className={`flex cursor-pointer items-start gap-3.5 rounded-2xl border-2 p-4 has-focus-visible:ring-4 has-focus-visible:ring-gold-400/40 ${form.isPriority ? 'border-gold-500 bg-gold-100' : 'border-ink-200 bg-white'}`}>
              <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-brand-700" checked={form.isPriority}
                onChange={(e) => setForm((f) => ({ ...f, isPriority: e.target.checked }))} />
              <span>
                <span className="flex items-center gap-2 font-display font-bold"><Icon name="priority" size={18} className="text-gold-800" />Priority lane</span>
                <span className="mt-0.5 block text-[15px]">I am a senior citizen, a person with disability (PWD) or pregnant.</span>
                <span className="hint block">Show your senior citizen or PWD ID at the window. Without it, staff may move you to the regular line.</span>
              </span>
            </label>
          )}

          <p className="flex items-start gap-2.5 text-[13px] leading-4.5 text-ink-600">
            <Icon name="lock" size={18} />
            <span>Only BAO staff see your name and ID. They are deleted automatically, as the Data Privacy Act (RA 10173) requires.</span>
          </p>
        </div>

        <div className="sticky bottom-0 z-10 border-t border-ink-200 bg-white px-4 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgb(23_35_27/0.06)] sm:rounded-t-2xl">
          {error && <p role="alert" className="notice notice-error mb-3"><Icon name="x" size={18} /><span>{error}</span></p>}
          <button disabled={busy || !services} className="btn btn-primary w-full">
            {busy ? 'Getting your number…' : <>Get my number<Icon name="chevron-right" /></>}
          </button>
          <p className="mt-3 text-center text-[13px] leading-4.5 text-ink-600">
            No phone? Ask the BAO counter for a number. <HelpLink section="payers">How it works</HelpLink>
          </p>
        </div>
      </form>
      <BrandFooter />
    </>
  );
}
