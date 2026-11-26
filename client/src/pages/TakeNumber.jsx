import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, saveTicket, savedTickets } from '../api.js';
import { BrandFooter, BrandHeader, HelpLink } from '../components/Brand.jsx';

const CLIENT_TYPES = [
  { value: 'student', label: 'Student / Parent', idLabel: 'Student ID' },
  { value: 'employee', label: 'Employee', idLabel: 'Employee ID' },
  { value: 'visitor', label: 'Visitor / Supplier', idLabel: null },
];

export default function TakeNumber() {
  const navigate = useNavigate();
  const [services, setServices] = useState([]);
  const [form, setForm] = useState({ clientType: 'student', serviceId: '', transactionTypeId: '', clientName: '', clientIdNo: '', contactNo: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = savedTickets();

  useEffect(() => { api('/services').then(setServices).catch((e) => setError(e.message)); }, []);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value, ...(k === 'serviceId' ? { transactionTypeId: '' } : {}) }));
  const type = CLIENT_TYPES.find((t) => t.value === form.clientType);
  const service = services.find((s) => String(s.id) === form.serviceId);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const ticket = await api('/tickets', { method: 'POST', body: form });
      saveTicket(ticket.code);
      navigate(`/t/${ticket.code}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const input = 'w-full rounded-lg border border-slate-300 px-3 py-2.5 focus:border-brand-700 focus:outline-none';

  return (
    <>
    <BrandHeader title="Take a number" subtitle="Business Affairs Office queue · get your number, then go to class while you wait." />
    <main className="mx-auto max-w-md p-5">
      <div className="mb-5 h-1 w-16 rounded bg-gold-400" />
      <p className="-mt-3 mb-5 text-right"><HelpLink section="payers" /></p>

      {mine.length > 0 && (
        <div className="mb-5 rounded-lg bg-brand-50 p-3 text-sm">
          You have a ticket on this phone. {mine.map((c) => <Link key={c} to={`/t/${c}`} className="ml-1 font-semibold text-brand-800 underline">View</Link>)}
        </div>
      )}

      <form onSubmit={submit} className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">I am a</legend>
          <div className="grid grid-cols-3 gap-2">
            {CLIENT_TYPES.map((t) => (
              <button type="button" key={t.value} onClick={() => setForm((f) => ({ ...f, clientType: t.value }))}
                className={`rounded-lg border px-2 py-2 text-sm ${form.clientType === t.value ? 'border-brand-800 bg-brand-800 text-white' : 'border-slate-300 bg-white'}`}>
                {t.label}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="block">
          <span className="mb-1 block text-sm font-medium">Service</span>
          <select required value={form.serviceId} onChange={set('serviceId')} className={input}>
            <option value="">Choose a service…</option>
            {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          {service && <span className="mt-1 block text-xs text-slate-500">{service.description}</span>}
        </label>

        {service?.transaction_types.length > 0 && (
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Transaction</span>
            <select required value={form.transactionTypeId} onChange={set('transactionTypeId')} className={input}>
              <option value="">Choose…</option>
              {service.transaction_types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        )}

        <label className="block">
          <span className="mb-1 block text-sm font-medium">Full name</span>
          <input required value={form.clientName} onChange={set('clientName')} className={input} autoComplete="name" />
        </label>

        {type.idLabel ? (
          <label className="block">
            <span className="mb-1 block text-sm font-medium">{type.idLabel}</span>
            <input required value={form.clientIdNo} onChange={set('clientIdNo')} className={input} />
          </label>
        ) : (
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Contact number</span>
            <input required type="tel" value={form.contactNo} onChange={set('contactNo')} className={input} autoComplete="tel" />
          </label>
        )}

        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        <button disabled={busy} className="w-full rounded-lg bg-brand-800 py-3 font-semibold text-white shadow-sm ring-2 ring-gold-400/0 hover:bg-brand-700 hover:ring-gold-400 disabled:opacity-60">
          {busy ? 'Getting your number…' : 'Get my number'}
        </button>
      </form>
    </main>
    <BrandFooter />
    </>
  );
}
