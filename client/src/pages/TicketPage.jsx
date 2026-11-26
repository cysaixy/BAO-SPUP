import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, saveTicket } from '../api.js';
import { BrandFooter, BrandHeader, HelpLink } from '../components/Brand.jsx';

const STATUS_TEXT = {
  waiting: 'Waiting',
  called: "It's your turn — please go to the BAO now",
  served: 'Done. Thank you!',
  skipped: 'Skipped — please ask BAO staff',
  cancelled: 'Cancelled',
  transferred: 'Moved to another counter',
};

export default function TicketPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [t, setT] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const load = () => api(`/tickets/${code}`)
      .then((d) => {
        if (!alive) return;
        if (d.transferredTo) { saveTicket(d.transferredTo); navigate(`/t/${d.transferredTo}`, { replace: true }); return; }
        setT(d); setError('');
      })
      .catch((e) => alive && setError(e.message));
    load();
    const id = setInterval(load, 10000); // replaced by Socket.IO in Sprint 3
    return () => { alive = false; clearInterval(id); };
  }, [code, navigate]);

  if (error && !t) return <main className="mx-auto max-w-md p-5 text-red-700">{error}</main>;
  if (!t) return <main className="mx-auto max-w-md p-5 text-slate-500">Loading…</main>;

  const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  return (
    <>
    <BrandHeader title="Your ticket" subtitle="Business Affairs Office" />
    <main className="mx-auto max-w-md p-5 text-center">
      <p className="text-sm text-slate-600">{t.service}{t.transactionType && ` · ${t.transactionType}`}</p>
      <div className={`my-4 rounded-2xl border-b-4 border-gold-400 p-6 text-white shadow-md ${t.status === 'called' ? 'animate-pulse bg-brand-500' : 'bg-brand-800'}`}>
        <p className="text-sm text-gold-300">Your number</p>
        <p className="font-display text-6xl font-bold tracking-wide">{t.number}</p>
        <p className="mt-2 font-medium">{STATUS_TEXT[t.status]}</p>
      </div>

      {t.status === 'waiting' && (
        <div className="grid grid-cols-2 gap-3 text-left">
          <Stat label="Now serving" value={t.nowServing ?? '—'} />
          <Stat label="Your position" value={t.position} />
          <Stat label="Estimated wait" value={`~${t.estimatedWaitMinutes} min`} />
          <Stat label="Come back by" value={time(t.comeBackBy)} />
        </div>
      )}

      {error && <p className="mt-4 text-sm text-amber-700">Offline, reconnecting…</p>}
      <p className="mt-6 text-xs text-slate-500">Keep this page or bookmark it. Alerts and Add to Calendar come in a later update.</p>
      <div className="mt-4 flex justify-center gap-4">
        <Link to="/" className="text-sm text-brand-800 underline">Take a number for another service</Link>
        <HelpLink section="payers" />
      </div>
    </main>
    <BrandFooter />
    </>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl border-l-4 border-gold-400 bg-white p-3 shadow-sm">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-xl font-semibold">{value}</p>
    </div>
  );
}
