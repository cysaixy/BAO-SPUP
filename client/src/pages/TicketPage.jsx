import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, apiUrl, cacheTicket, cachedTicket, forgetTicket, saveTicket } from '../api.js';
import { AppBar, BrandFooter, HelpLink } from '../components/Brand.jsx';
import Icon from '../components/Icon.jsx';
import { useLive } from '../live.js';
import { alertsOn, enableAlerts, isIOS, isStandalone } from '../push.js';

const STATUS = {
  waiting: { label: 'Waiting', pill: 'bg-gold-100 text-gold-800' },
  called: { label: 'Your turn', pill: 'bg-gold-400 text-brand-900' },
  served: { label: 'Served', pill: 'bg-brand-50 text-brand-700' },
  skipped: { label: 'Skipped', pill: 'bg-warn-50 text-warn-700' },
  cancelled: { label: 'Cancelled', pill: 'bg-ink-100 text-ink-600' },
  transferred: { label: 'Moved', pill: 'bg-ink-100 text-ink-600' },
};
const ENDED = ['served', 'cancelled'];
const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

export default function TicketPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [t, setT] = useState(() => cachedTicket(code));
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [notice, setNotice] = useState('');
  const [grace, setGrace] = useState(10);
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

  useEffect(() => { api('/queue/settings').then((s) => setGrace(s.graceMinutes)).catch(() => {}); }, []);

  if (error && !t) {
    return (
      <Shell>
        <p className="notice notice-error"><Icon name="x" size={18} /><span>{error}</span></p>
        <Link to="/" className="btn btn-primary mt-5 w-full">Take a number</Link>
      </Shell>
    );
  }
  if (!t) {
    return <Shell><p className="text-center text-ink-600">{offline ? 'You are offline. Connect to the internet to see your ticket.' : 'Loading your ticket…'}</p></Shell>;
  }
  if (t.status === 'called') return <YourTurn t={t} grace={grace} />;

  async function cancel() {
    if (!confirm(`Give up number ${t.number}? You will need to take a new number if you change your mind.`)) return;
    try {
      await api(`/tickets/${code}/cancel`, { method: 'POST' });
      forgetTicket(code);
      load();
    } catch (e) { setNotice(e.message); }
  }

  const ended = ENDED.includes(t.status);
  const status = STATUS[t.status] ?? STATUS.waiting;
  return (
    <>
      <AppBar />
      <main className="mx-auto max-w-md space-y-5 px-4 pt-6 pb-4">
        {offline && (
          <p className="notice notice-warn">
            <Icon name="wifi-off" size={18} />
            <span>Offline, reconnecting… Showing your last known place{t.cachedAt ? ` (${time(new Date(t.cachedAt).toISOString())})` : ''}.</span>
          </p>
        )}

        <article className="overflow-hidden rounded-3xl bg-white shadow-raised">
          <div className={`border-t-[6px] border-gold-400 px-5.5 pt-5 pb-6 text-white ${ended ? 'bg-ink-600' : 'bg-brand-800'}`}>
            <div className="flex items-center justify-between gap-3">
              <span className="over text-gold-400">Your number</span>
              <span className={`pill ${status.pill}`}>{status.label}</span>
            </div>
            <p className="mt-2.5 font-display text-[76px] leading-20 font-extrabold tracking-tight">{t.number}</p>
            <p className="mt-0.5 text-[17px] leading-6 font-semibold">{t.service}</p>
            {t.transactionType && <p className="text-[15px] leading-5.5 text-white/85">{t.transactionType}</p>}
            {t.department && <p className="mt-1.5 flex items-center gap-1.5 text-[13px] leading-4.5 text-white/85"><Icon name="school" size={16} className="text-gold-400" />{t.department}</p>}
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] leading-4.5 text-white/70">
              <span className="flex items-center gap-1.5"><Icon name="clock" size={14} />Taken {time(t.createdAt)}</span>
              {t.clientName && <span className="flex items-center gap-1.5"><Icon name="user" size={14} />{t.clientName}</span>}
            </p>
            {t.isPriority && !ended && (
              <p className="mt-3 flex items-start gap-2 rounded-xl bg-gold-400 px-3 py-2 text-[13px] leading-4.5 font-semibold text-brand-900">
                <Icon name="priority" size={18} />Priority lane. Bring your senior citizen or PWD ID to the window.
              </p>
            )}
          </div>
          <div className="relative flex h-6 items-center bg-white" aria-hidden>
            <span className="absolute -left-3 size-6 rounded-full bg-ink-50" />
            <span className="mx-4.5 flex-1 border-t-2 border-dashed border-ink-200" />
            <span className="absolute -right-3 size-6 rounded-full bg-ink-50" />
          </div>
          {t.status === 'waiting' ? (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4.5 px-5.5 pt-1 pb-5.5">
              <Stat label="Now serving" value={t.nowServing ?? '—'} />
              <Stat label="Your place" value={t.position === 1 ? 'Next in line' : `${ordinal(t.position)} in line`} />
              <Stat label="Estimated wait" value={t.estimatedWaitMinutes < 1 ? 'Any moment' : `~${t.estimatedWaitMinutes} min`} />
              <Stat label="Come back by" value={time(t.comeBackBy)} />
            </dl>
          ) : (
            <p className="px-5.5 pt-1 pb-5.5 text-[17px] leading-6.5 text-ink-900">
              {t.status === 'served' && 'Done. Thank you for visiting the Business Affairs Office!'}
              {t.status === 'cancelled' && 'You gave up this number. Take a new one whenever you are ready.'}
              {t.status === 'skipped' && 'You were called but were not at the counter.'}
              {t.status === 'transferred' && 'You were moved to another counter. Opening your new number…'}
            </p>
          )}
        </article>

        {t.status === 'served' && <Feedback code={code} done={t.rated} onDone={load} />}

        {t.status === 'waiting' && (
          <>
            <Progress t={t} />
            <Alerts code={code} />
            <InstallCard />
            <p className="flex items-center justify-center gap-2.5 text-[13px] leading-4.5 text-ink-600">
              <span className={connected ? 'live-dot' : 'size-2.5 shrink-0 rounded-full bg-ink-400'} />
              {connected ? 'Live. This page updates by itself, so you can lock your phone.' : 'Updating every few seconds. Keep this page open or bookmark it.'}
            </p>
          </>
        )}

        {t.status === 'skipped' && (
          <p className="notice notice-warn">
            <Icon name="clock" size={18} />
            <span>If you are at the BAO now, tell the staff your number. They can put you back in line, 3 places behind.</span>
          </p>
        )}

        {notice && <p className="notice notice-error"><Icon name="x" size={18} /><span>{notice}</span></p>}

        <div className="flex flex-col items-center gap-3.5 pt-2">
          {ended ? (
            <Link to="/" className="btn btn-primary w-full">Take a new number</Link>
          ) : (
            <Link to="/" className="font-semibold text-brand-700 underline underline-offset-3">Take a number for another counter</Link>
          )}
          {t.status === 'waiting' && (
            <button onClick={cancel} className="cursor-pointer px-2 py-2.5 text-sm font-semibold text-danger-600 underline underline-offset-3">I don't need this number anymore</button>
          )}
          <HelpLink section="payers" className="text-sm" />
        </div>
      </main>
      <BrandFooter />
    </>
  );
}

/** Full-screen "it's your turn" view: a gold panel with the number, then where to go. */
function YourTurn({ t, grace }) {
  return (
    <div className="flex min-h-dvh flex-col overflow-hidden bg-ink-50 supports-[overflow:clip]:overflow-clip">
      <AppBar />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col text-center" aria-live="assertive">
        {/* Gold panel: the number on a white disc with a green rim; green rings ripple out to show it's being called */}
        <section className="flex flex-col items-center rounded-b-[28px] bg-gold-400 px-5 pt-6 pb-8 compact:pt-4 compact:pb-6">
          <span className="pill bg-brand-800 px-4 py-1.5 text-[15px] text-white shadow-[0_6px_18px_rgb(0_56_28/0.25)]">
            <Icon name="bell" size={17} strokeWidth={2.25} className="origin-top text-gold-400 motion-safe:animate-ring" />It's your turn
          </span>
          <div className="relative mt-6 grid size-60 place-items-center min-[380px]:size-66 compact:mt-4 compact:size-52">
            <span aria-hidden className="absolute -inset-10 rounded-full bg-[radial-gradient(closest-side,rgb(255_255_255/0.5),transparent)]" />
            <span aria-hidden className="absolute inset-0 rounded-full border-2 border-brand-800/60 opacity-0 motion-safe:animate-ripple" />
            <span aria-hidden className="absolute inset-0 rounded-full border-2 border-brand-800/60 opacity-0 motion-safe:animate-ripple-late" />
            <div className="relative flex size-48 flex-col items-center justify-center rounded-full bg-white shadow-[0_14px_34px_rgb(107_86_0/0.35)] ring-6 ring-brand-800 min-[380px]:size-52 compact:size-42">
              <span className="over text-[11px] text-ink-600">Your number</span>
              <span className="mt-1.5 font-display text-[50px] leading-none font-extrabold tracking-tight text-brand-800 min-[380px]:text-[56px] compact:text-[44px]">{t.number}</span>
            </div>
          </div>
        </section>

        <div className="flex flex-col items-center px-5 pt-7 pb-7 compact:pt-5 compact:pb-5">
          <p className="over text-[13px] tracking-[0.14em] text-ink-600">Please go to</p>
          <p className={`mt-1.5 font-display font-extrabold text-balance text-brand-700 ${t.windowNo ? 'text-5xl leading-13' : 'text-[30px] leading-9 min-[380px]:text-[34px] min-[380px]:leading-10'}`}>
            {t.windowNo ? `Window ${t.windowNo}` : 'the BAO counter'}
          </p>

          <div className="card mt-5 w-full divide-y divide-ink-200 overflow-hidden text-left shadow-card compact:mt-4">
            <TurnRow icon="layers">
              <b className="block font-semibold">{t.service}</b>
              {t.transactionType && <span className="block text-ink-600">{t.transactionType}</span>}
              {t.department && <span className="block text-ink-600">{t.department}</span>}
            </TurnRow>
            {t.isPriority && <TurnRow icon="priority" gold>Priority lane. Have your senior citizen or PWD ID ready.</TurnRow>}
            <TurnRow icon="clock">Please come now. We hold your number for <b className="font-bold whitespace-nowrap text-brand-700">{grace} minutes</b>.</TurnRow>
          </div>
        </div>
      </main>
      <p className="flex items-center justify-center gap-2.5 bg-brand-800 px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-[15px] font-semibold text-white">
        <Icon name="smartphone" size={20} className="shrink-0 text-gold-400" />Show this screen at the counter
      </p>
    </div>
  );
}

/** One line of the "it's your turn" details card: a tinted icon and its text. */
function TurnRow({ icon, gold = false, children }) {
  return (
    <div className="flex items-start gap-3 px-4 py-3.5 text-[15px] leading-5.5 text-ink-900">
      <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${gold ? 'bg-gold-100 text-gold-800' : 'bg-brand-50 text-brand-700'}`}><Icon name={icon} size={18} /></span>
      <p className="min-w-0 flex-1 pt-1.25">{children}</p>
    </div>
  );
}

/** Where you are in line: now serving → people ahead → you. */
function Progress({ t }) {
  const ahead = Math.max(0, (t.position ?? 1) - 1);
  const shown = Math.min(ahead, 3);
  const extra = ahead - shown;
  return (
    <section className="card px-4.5 pt-4.5 pb-4">
      <div className="flex items-center justify-between gap-3">
        <b className="font-semibold">{ahead === 0 ? "You're next" : `${ahead} ${ahead === 1 ? 'person' : 'people'} ahead of you`}</b>
        <span className="text-[13px] text-ink-600">Updated {time(new Date().toISOString())}</span>
      </div>
      <div className="mt-4 flex items-start" role="img"
        aria-label={`Now serving ${t.nowServing ?? 'no one yet'}. ${ahead} ahead of you. You are ${t.number}.`}>
        <Node label={t.nowServing ?? '—'} sub="serving" kind="done" />
        {Array.from({ length: shown }, (_, i) => (
          <Fragment key={i}>
            <Bar done={false} />
            <Node label={extra && i === shown - 1 ? `+${extra + 1}` : ''} sub="" />
          </Fragment>
        ))}
        <Bar done={ahead === 0} />
        <Node label={t.number} sub="you" kind="you" />
      </div>
      {ahead > 0 && <p className="mt-3 text-[13px] leading-4.5 text-ink-600">Some people took a number earlier and are on their way back, so the line can move faster than it looks.</p>}
    </section>
  );
}

function Node({ label, sub, kind }) {
  const dot = kind === 'done' ? 'border-brand-700 bg-brand-700' : kind === 'you' ? 'border-gold-400 bg-gold-400 ring-4 ring-gold-100' : 'border-ink-400 bg-white';
  return (
    <span className="flex w-11 shrink-0 flex-col items-center gap-1.5 min-[360px]:w-14.5">
      <span className={`size-4 rounded-full border-2 ${dot}`} />
      <span className={`font-display text-[13px] leading-4 font-bold ${kind === 'you' ? 'text-ink-900' : 'text-ink-600'}`}>{label || ' '}</span>
      <span className="text-[11px] leading-3.5 text-ink-600">{sub || ' '}</span>
    </span>
  );
}

const Bar = ({ done }) => <span className={`mt-1.75 h-0.5 flex-1 ${done ? 'bg-brand-700' : 'bg-ink-200'}`} />;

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
    denied: 'Notifications are blocked. Allow them for this site in your browser settings, or use the calendar reminder.',
    unsupported: "This browser can't show alerts. Use the calendar reminder and keep this page open.",
    'needs-install': 'On iPhone, alerts only work after you add BAO Queue to your Home Screen (steps below). Or use the calendar reminder.',
    'server-off': 'Alerts are not available right now. Use the calendar reminder.',
  };
  return (
    <section className="card space-y-4 p-4.5">
      <div className="flex items-start gap-3.5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700"><Icon name="bell" size={22} /></span>
        <div>
          <h2 className="font-display text-base font-bold">Get alerted on this phone</h2>
          <p className="mt-0.5 text-[13px] leading-4.5 text-ink-600">We'll notify you when your turn is near and when it's your turn.</p>
        </div>
      </div>
      <div className="space-y-2">
        {state === 'on' ? (
          <p className="notice notice-info"><Icon name="check" size={18} /><span>Alerts are on. You can lock your phone or close this page.</span></p>
        ) : (
          <button disabled={busy} className="btn btn-primary w-full"
            onClick={async () => { setBusy(true); try { setState(await enableAlerts(code)); } catch { setState('server-off'); } finally { setBusy(false); } }}>
            <Icon name="bell" />{busy ? 'Turning on…' : 'Turn on alerts'}
          </button>
        )}
        {messages[state] && <p className="notice notice-warn"><Icon name="bell" size={18} /><span>{messages[state]}</span></p>}
        <a href={apiUrl(`/tickets/${code}/calendar.ics`)} className="btn btn-secondary w-full"><Icon name="calendar" />Add a calendar reminder</a>
        <p className="text-center text-[13px] leading-4.5 text-ink-600">Reminds you 10 minutes before your estimated turn. Works on any phone.</p>
      </div>
    </section>
  );
}

/** Android: the browser's install prompt. iPhone: steps for Share → Add to Home Screen. */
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
    <section className="card p-4.5">
      <div className="flex items-start gap-3.5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gold-100 text-gold-800"><Icon name="smartphone" size={22} /></span>
        <div>
          <h2 className="font-display text-base font-bold">Install BAO Queue</h2>
          <p className="mt-0.5 text-[13px] leading-4.5 text-ink-600">Opens like an app and gets alerts even when it's closed.</p>
        </div>
      </div>
      {prompt ? (
        <button onClick={async () => { prompt.prompt(); await prompt.userChoice; hide(); }} className="btn btn-secondary btn-md mt-4">Install</button>
      ) : (
        <ol className="mt-4 space-y-2 text-sm text-ink-900">
          <li>1. Tap the <b>Share</b> button <span aria-hidden className="inline-block rounded border border-ink-200 px-1">⬆︎</span> at the bottom of Safari.</li>
          <li>2. Scroll and tap <b>Add to Home Screen</b> <span aria-hidden className="inline-block rounded border border-ink-200 px-1">＋</span>.</li>
          <li>3. Tap <b>Add</b>, then open <b>BAO Queue</b> from your Home Screen and turn on alerts.</li>
        </ol>
      )}
      <button onClick={hide} className="mt-3 block cursor-pointer text-[13px] text-ink-600 underline">Not now</button>
    </section>
  );
}

/** 1–5 stars and an optional comment, once, after being served. */
function Feedback({ code, done, onDone }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (done) {
    return <p className="notice notice-info text-sm"><Icon name="check" size={18} /><span>Thank you for your feedback! It helps the BAO serve you better.</span></p>;
  }
  const labels = ['Tap a star to rate', 'Very poor', 'Poor', 'Okay', 'Good', 'Excellent'];
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try { await api(`/tickets/${code}/feedback`, { method: 'POST', body: { rating, comment } }); onDone(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="card space-y-4 p-4.5">
      <div className="flex items-start gap-3.5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gold-100 text-gold-800"><Icon name="star" size={22} /></span>
        <div>
          <h2 className="font-display text-base font-bold">How was your BAO visit today?</h2>
          <p className="mt-0.5 text-[13px] leading-4.5 text-ink-600">It takes a few seconds and helps the office improve.</p>
        </div>
      </div>
      <div>
        <div className="flex justify-between gap-1 sm:justify-start sm:gap-2" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}: ${labels[n]}`}
              onClick={() => setRating(n)}
              className={`flex size-12 cursor-pointer items-center justify-center rounded-xl transition-colors hover:bg-gold-100 focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:outline-none ${n <= rating ? 'text-gold-500' : 'text-ink-300'}`}>
              <Icon name="star" size={34} filled={n <= rating} strokeWidth={1.5} />
            </button>
          ))}
        </div>
        <p className={`mt-1 text-sm font-semibold ${rating ? 'text-gold-800' : 'text-ink-600'}`} aria-live="polite">{labels[rating]}</p>
      </div>
      <label className="block">
        <span className="field-label">Comment <span className="font-normal text-ink-600">(optional)</span></span>
        <textarea maxLength={300} rows={3} value={comment} onChange={(e) => setComment(e.target.value)}
          placeholder="What went well, or what could be better?" className="input h-auto py-3 text-base" />
        <span className="hint block">Please don't include your ID or other personal details.</span>
      </label>
      {error && <p role="alert" className="notice notice-error"><Icon name="x" size={18} /><span>{error}</span></p>}
      <button disabled={!rating || busy} className="btn btn-primary w-full">{busy ? 'Sending…' : 'Send feedback'}</button>
    </form>
  );
}

function Shell({ children }) {
  return (
    <>
      <AppBar />
      <main className="mx-auto max-w-md px-4 pt-10">{children}</main>
    </>
  );
}

function Stat({ label, value }) {
  return (
    <div>
      <dt className="over mb-1 text-ink-600">{label}</dt>
      <dd className="font-display text-xl leading-6.5 font-bold text-ink-900">{value}</dd>
    </div>
  );
}
