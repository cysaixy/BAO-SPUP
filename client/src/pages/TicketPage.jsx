import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, apiUrl, cacheTicket, cachedTicket, forgetTicket, saveTicket } from '../api.js';
import { BrandFooter, BrandHeader, HelpLink } from '../components/Brand.jsx';
import { useLive } from '../live.js';
import { alertsOn, enableAlerts, isIOS, isStandalone } from '../push.js';

const STATUS_TEXT = {
  waiting: 'Waiting',
  called: "It's your turn — please go to the BAO now",
  served: 'Done. Thank you!',
  skipped: 'Skipped — please approach the BAO staff',
  cancelled: 'Cancelled',
  transferred: 'Moved to another counter',
};
const ENDED = ['served', 'cancelled'];
const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export default function TicketPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [t, setT] = useState(() => cachedTicket(code));
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [notice, setNotice] = useState('');
  const prevStatus = useRef(t?.status);

  const load = useCallback(() => api(`/tickets/${code}`)
    .then((d) => {
      if (d.transferredTo) {
        saveTicket(d.transferredTo);
        forgetTicket(code);
        navigate(`/t/${d.transferredTo}`, { replace: true });
        return;
      }
      if (d.status === 'called' && prevStatus.current !== 'called') signalTurn();
      prevStatus.current = d.status;
      setT(d); cacheTicket(d); setError(''); setOffline(false);
      if (ENDED.includes(d.status)) forgetTicket(code);
    })
    .catch((e) => { if (e.offline) setOffline(true); else setError(e.message); }), [code, navigate]);

  // Live updates (Socket.IO); a slow poll stays on as a safety net
  const connected = useLive(t ? { serviceId: t.serviceId, ticketCode: code } : { ticketCode: code }, (name, data) => {
    if (name === 'ticket:transferred' && data?.newCode) {
      saveTicket(data.newCode); forgetTicket(code); navigate(`/t/${data.newCode}`, { replace: true });
    } else {
      load();
    }
  });

  useEffect(() => {
    load();
    const id = setInterval(load, connected ? 60_000 : 15_000);
    const onOnline = () => load();
    window.addEventListener('online', onOnline);
    return () => { clearInterval(id); window.removeEventListener('online', onOnline); };
  }, [load, connected]);

  if (error && !t) return <Shell><p className="text-red-700">{error}</p><Link to="/" className="mt-4 inline-block text-brand-700 underline">Take a number</Link></Shell>;
  if (!t) return <Shell><p className="text-slate-500">{offline ? 'You are offline. Connect to the internet to see your ticket.' : 'Loading…'}</p></Shell>;

  async function cancel() {
    if (!confirm(`Give up number ${t.number}? You will need to take a new number if you change your mind.`)) return;
    try {
      await api(`/tickets/${code}/cancel`, { method: 'POST' });
      forgetTicket(code);
      load();
    } catch (e) { setNotice(e.message); }
  }

  const called = t.status === 'called';
  return (
    <>
      <BrandHeader title="Your ticket" subtitle={`${t.service}${t.transactionType ? ` · ${t.transactionType}` : ''}`} />
      <main className="mx-auto max-w-md p-5 text-center">
        {offline && (
          <p className="mb-3 rounded-lg bg-amber-50 p-2 text-sm text-amber-800">
            Offline, reconnecting… Showing your last known position{t.cachedAt ? ` (${time(new Date(t.cachedAt).toISOString())})` : ''}.
          </p>
        )}
        <div className={`rounded-2xl border-b-4 border-gold-400 p-6 text-white shadow-md ${called ? 'animate-pulse bg-brand-500' : ENDED.includes(t.status) ? 'bg-slate-500' : 'bg-brand-800'}`}>
          <p className="text-sm text-gold-300">Your number</p>
          <p className="font-display text-6xl font-extrabold tracking-wide">{t.number}</p>
          <p className="mt-2 font-medium">{STATUS_TEXT[t.status]}</p>
          {called && t.windowNo && <p className="mt-1 text-2xl font-bold text-gold-300">Window {t.windowNo}</p>}
          {t.isPriority && <p className="mt-2 inline-block rounded-full bg-gold-400 px-3 py-0.5 text-xs font-bold text-brand-900">PRIORITY LANE · bring your senior/PWD ID</p>}
          {t.department && <p className="mt-2 text-xs text-white/80">{t.department}</p>}
          <p className="mt-3 text-xs text-white/70">Issued {time(t.createdAt)} at the BAO</p>
        </div>

        {t.status === 'served' && <Feedback code={code} done={t.rated} onDone={load} />}

        {t.status === 'waiting' && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3 text-left">
              <Stat label="Now serving" value={t.nowServing ?? '—'} />
              <Stat label="Your position" value={t.position} />
              <Stat label="Estimated wait" value={t.estimatedWaitMinutes < 1 ? 'Any moment' : `~${t.estimatedWaitMinutes} min`} />
              <Stat label="Come back by" value={time(t.comeBackBy)} />
            </div>
            {t.position > 1 && (
              <p className="mt-3 text-xs text-slate-500">
                {t.position - 1} {t.position - 1 === 1 ? 'person is' : 'people are'} ahead of you. Some took a number earlier and are on their way back.
              </p>
            )}
            <Alerts code={code} />
            <a href={apiUrl(`/tickets/${code}/calendar.ics`)}
              className="mt-3 block rounded-xl border border-brand-700 px-4 py-3 font-semibold text-brand-800 hover:bg-brand-50">
              📅 Add a reminder to my calendar
            </a>
            <p className="mt-1 text-xs text-slate-500">Reminds you 10 minutes before your estimated turn. Works on any phone.</p>
            <InstallCard />
            <button onClick={cancel} className="mt-6 text-sm text-red-700 underline">I don't need this number anymore</button>
          </>
        )}

        {t.status === 'skipped' && (
          <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            You weren't at the counter when called. If you're at the BAO now, tell the staff your number. They can put you back in line, 3 places behind.
          </p>
        )}

        {notice && <p className="mt-3 text-sm text-red-700">{notice}</p>}
        <p className="mt-6 text-xs text-slate-500">
          {connected ? '● Live: this page updates by itself.' : 'Updating every few seconds.'} Keep this page or bookmark it.
        </p>
        <div className="mt-4 flex justify-center gap-4">
          <Link to="/" className="text-sm text-brand-800 underline">Take a number for another service</Link>
          <HelpLink section="payers" />
        </div>
      </main>
      <BrandFooter />
    </>
  );
}

/** Sound + vibration when the client is called while the page is open. */
function signalTurn() {
  try { navigator.vibrate?.([300, 150, 300, 150, 600]); } catch { /* not supported */ }
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1100, 880].forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      const at = ctx.currentTime + i * 0.35;
      g.gain.setValueAtTime(0.25, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
      o.start(at); o.stop(at + 0.3);
    });
  } catch { /* audio blocked until the user taps the page */ }
}

function Alerts({ code }) {
  const [state, setState] = useState(() => (alertsOn(code) ? 'on' : 'off'));
  const [busy, setBusy] = useState(false);
  const messages = {
    denied: 'Notifications are blocked. Allow them for this site in your browser settings, or use the calendar reminder below.',
    unsupported: "This browser can't show alerts. Use the calendar reminder below and keep this page open.",
    'needs-install': 'On iPhone, alerts only work after you add BAO Queue to your Home Screen (steps below). Or use the calendar reminder.',
    'server-off': 'Alerts are not available right now. Use the calendar reminder below.',
  };
  if (state === 'on') {
    return <p className="mt-4 rounded-xl bg-brand-50 p-3 text-sm text-brand-800">🔔 Alerts are on. We'll notify you when you're near and when it's your turn.</p>;
  }
  return (
    <div className="mt-4">
      <button disabled={busy}
        onClick={async () => { setBusy(true); try { setState(await enableAlerts(code)); } catch { setState('server-off'); } finally { setBusy(false); } }}
        className="w-full rounded-xl bg-brand-800 px-4 py-3 font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-60">
        🔔 {busy ? 'Turning on…' : 'Alert me when my turn is near'}
      </button>
      {messages[state] && <p className="mt-2 text-sm text-amber-800">{messages[state]}</p>}
    </div>
  );
}

/** Android: the browser's install prompt. iPhone: picture steps for Share → Add to Home Screen. */
function InstallCard() {
  const [prompt, setPrompt] = useState(null);
  const [hidden, setHidden] = useState(() => isStandalone() || localStorage.getItem('bao.installHidden') === '1');
  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setPrompt(e); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);
  if (hidden || (!prompt && !isIOS())) return null;
  const hide = () => { localStorage.setItem('bao.installHidden', '1'); setHidden(true); };
  return (
    <div className="mt-5 rounded-xl border-l-4 border-gold-400 bg-white p-4 text-left shadow-sm">
      <p className="font-semibold text-brand-900">Install BAO Queue on your phone</p>
      <p className="mt-1 text-sm text-slate-600">Opens like an app and gets alerts even when it's closed.</p>
      {prompt ? (
        <button onClick={async () => { prompt.prompt(); await prompt.userChoice; hide(); }}
          className="mt-3 rounded-lg bg-brand-800 px-4 py-2 font-semibold text-white">Install</button>
      ) : (
        <ol className="mt-3 space-y-2 text-sm text-slate-700">
          <li>1. Tap the <b>Share</b> button <span aria-hidden className="inline-block rounded border px-1">⬆︎</span> at the bottom of Safari.</li>
          <li>2. Scroll and tap <b>Add to Home Screen</b> <span aria-hidden className="inline-block rounded border px-1">＋</span>.</li>
          <li>3. Tap <b>Add</b>, then open <b>BAO Queue</b> from your Home Screen and turn on alerts.</li>
        </ol>
      )}
      <button onClick={hide} className="mt-3 block text-xs text-slate-500 underline">Not now</button>
    </div>
  );
}

/** 1–5 stars and an optional comment, once, after being served. */
function Feedback({ code, done, onDone }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (done) return <p className="mt-4 rounded-xl bg-brand-50 p-3 text-sm text-brand-800">Thank you for your feedback!</p>;
  const labels = ['', 'Very poor', 'Poor', 'Okay', 'Good', 'Excellent'];
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try { await api(`/tickets/${code}/feedback`, { method: 'POST', body: { rating, comment } }); onDone(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="mt-4 rounded-xl border-l-4 border-gold-400 bg-white p-4 text-left shadow-sm">
      <p className="font-semibold text-brand-900">How was your BAO visit today?</p>
      <div className="mt-2 flex gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}: ${labels[n]}`}
            onClick={() => setRating(n)}
            className={`text-4xl leading-none ${n <= rating ? 'text-gold-500' : 'text-slate-300'}`}>★</button>
        ))}
      </div>
      <p className="mt-1 h-5 text-sm text-slate-600">{labels[rating]}</p>
      <label className="mt-2 block text-sm">Comment (optional, don't include personal details)
        <textarea maxLength={300} rows={2} value={comment} onChange={(e) => setComment(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-brand-700 focus:outline-none" />
      </label>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <button disabled={!rating || busy} className="mt-3 w-full rounded-lg bg-brand-800 py-2.5 font-semibold text-white disabled:opacity-50">
        {busy ? 'Sending…' : 'Send feedback'}
      </button>
    </form>
  );
}

function Shell({ children }) {
  return (<><BrandHeader title="Your ticket" /><main className="mx-auto max-w-md p-5 text-center">{children}</main></>);
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl border-l-4 border-gold-400 bg-white p-3 shadow-sm">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-xl font-semibold">{value}</p>
    </div>
  );
}
