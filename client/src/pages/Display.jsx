import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { Logo } from '../components/Brand.jsx';
import Icon from '../components/Icon.jsx';
import { useLive } from '../live.js';

// TV screen for the BAO: big "Now serving" per service, next numbers, numbers only (no names, RA 10173).
export default function Display() {
  const [data, setData] = useState(null);
  const [flash, setFlash] = useState(null); // { number, windowNo, service }
  const [clock, setClock] = useState(new Date());
  const [soundOn, setSoundOn] = useState(false);
  const flashTimer = useRef();

  const load = useCallback(() => api('/queue/now-serving').then(setData).catch(() => {}), []);

  const connected = useLive({ display: true }, (name, d) => {
    if (name === 'ticket:called' && d?.number) {
      setFlash(d);
      clearTimeout(flashTimer.current);
      flashTimer.current = setTimeout(() => setFlash(null), 8000);
      if (soundOn) announce(d);
    }
    load();
  });

  useEffect(() => {
    load();
    const poll = setInterval(load, connected ? 60_000 : 10_000);
    const tick = setInterval(() => setClock(new Date()), 1000);
    return () => { clearInterval(poll); clearInterval(tick); };
  }, [load, connected]);

  const services = data?.services ?? [];
  const n = Math.max(services.length, 1);
  const numberSize = `clamp(56px, ${Math.min(26 / n, 12)}vw, 168px)`;
  return (
    <div className="flex min-h-dvh flex-col bg-ink-50 fit:h-dvh fit:overflow-hidden" onClick={() => setSoundOn(true)}>
      <header className="safe-top sticky top-0 z-40 flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b-8 border-gold-400 bg-brand-800 px-4 py-3 lg:px-[3vw] lg:py-[1.6vh]">
        <div className="flex min-w-0 items-center gap-3 lg:gap-[1.2vw]">
          {/* Seal: 48 px on phones, 64 px on tablets, 96 px on the TV */}
          <span className="shrink-0 *:size-12! sm:*:size-16! lg:*:size-24!"><Logo size={96} /></span>
          <div className="min-w-0">
            <p className="font-wordmark text-[clamp(17px,2.3vw,48px)] leading-tight text-white sm:whitespace-nowrap">St. Paul University Philippines</p>
            <p className="over mt-1 text-[clamp(10px,0.95vw,20px)] tracking-[0.24em] text-gold-400">Business Affairs Office</p>
          </div>
        </div>
        <div className="ml-auto text-right text-white">
          <p className="font-display text-[clamp(22px,2.9vw,60px)] leading-none font-extrabold tabular-nums">{clock.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
          <p className="mt-1.5 text-[clamp(12px,1.05vw,22px)] text-white/75">{clock.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        </div>
      </header>

      {/* One column on phones, two on tablets, one per counter on the TV */}
      <main className="grid min-h-0 flex-1 grid-cols-1 gap-4 px-4 py-4 sm:grid-cols-2 sm:px-[2.5vw] sm:py-[3vh] fit:auto-rows-fr fit:py-[2vh] lg:grid-cols-[repeat(var(--cols),minmax(0,1fr))] lg:gap-[1.5vw]" style={{ '--cols': n }}>
        {!data && <p className="self-center text-center text-2xl text-ink-600">Loading…</p>}
        {services.map((s) => {
          const [first, ...more] = s.atWindows;
          return (
            <section key={s.serviceId} className="flex min-h-0 flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_1px_2px_rgb(23_35_27/0.06),0_8px_24px_rgb(23_35_27/0.08)]">
              <h2 className="flex shrink-0 items-center gap-4 border-b border-ink-200 px-5 py-4 sm:px-7 sm:py-[1.8vh] lg:min-h-[12vh] lg:py-[2.2vh]">
                <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-brand-800 font-display text-[28px] font-extrabold text-gold-400">{s.prefix}</span>
                <span className="min-w-0 font-display text-[clamp(18px,1.4vw,30px)] leading-tight font-extrabold tracking-wide text-brand-800 uppercase">{s.service}</span>
              </h2>
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[1.2vh] px-4 py-[2vh] text-center">
                <p className="over text-[clamp(14px,1.05vw,22px)] tracking-[0.14em] text-ink-600">Now serving</p>
                {first ? (
                  <>
                    <p className="font-display leading-none font-extrabold tracking-tight text-brand-700" style={{ fontSize: numberSize }}>{first.number}</p>
                    {first.windowNo && <p className="rounded-full bg-gold-400 px-6 py-2.5 font-display text-[clamp(18px,1.5vw,32px)] leading-tight font-extrabold text-brand-900">Window {first.windowNo}</p>}
                    {more.slice(0, 2).map((c) => (
                      <p key={c.number} className="mt-1 font-display text-[clamp(20px,2vw,44px)] font-extrabold text-brand-700">
                        {c.number}{c.windowNo && <span className="ml-3 rounded-full bg-gold-100 px-3 py-0.5 align-middle text-[0.55em] text-gold-800">Window {c.windowNo}</span>}
                      </p>
                    ))}
                  </>
                ) : (
                  <>
                    <p className="font-display leading-none font-extrabold tracking-tight text-ink-300" style={{ fontSize: numberSize }}>{s.nowServing ?? '—'}</p>
                    <p className="text-[clamp(14px,1.1vw,22px)] text-ink-600">{s.nowServing ? 'Last number called' : 'No numbers called yet'}</p>
                  </>
                )}
                {s.windowsOnBreak?.length > 0 && (
                  <p className="mt-[1.2vh] flex items-center gap-2 rounded-full bg-warn-50 px-4 py-1.5 text-[clamp(14px,1.05vw,22px)] font-semibold text-warn-700">
                    <Icon name="coffee" size={22} />
                    {s.windowsOnBreak.length === 1 ? 'Window' : 'Windows'} {s.windowsOnBreak.join(', ')} on break
                  </p>
                )}
              </div>
              <div className="shrink-0 border-t border-ink-200 bg-ink-50 px-5 pt-4 pb-5 sm:px-7 sm:pt-[1.6vh] sm:pb-[2vh] lg:pt-[2vh] lg:pb-[2.4vh]">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="over text-[clamp(12px,0.85vw,16px)] text-ink-600">Next</p>
                  <p className="text-[clamp(14px,0.95vw,18px)] text-ink-600">{s.waiting} waiting</p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2.5 fit:max-lg:mt-2 fit:max-lg:gap-2">
                  {s.next.length ? s.next.map((num) => (
                    <span key={num} className="rounded-xl border-[1.5px] border-ink-200 bg-white px-3 py-1.5 font-display text-[clamp(18px,1.35vw,28px)] font-bold whitespace-nowrap text-brand-800">{num}</span>
                  )) : <span className="text-[clamp(14px,1vw,20px)] text-ink-400">No one waiting</span>}
                </div>
              </div>
            </section>
          );
        })}
      </main>

      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-2 bg-brand-900 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-white lg:px-[3vw] lg:py-[2vh]">
        <p className="flex min-w-0 items-center gap-3.5 text-[clamp(15px,1.15vw,24px)]">
          {data?.notice && <Icon name="volume" size={26} className="text-gold-400" />}
          <span className="lg:truncate">{data?.notice}</span>
        </p>
        <p className="flex flex-wrap items-center gap-3 text-[clamp(13px,0.95vw,18px)] text-white/80 sm:shrink-0">
          <span className={connected ? 'live-dot' : 'size-2.5 rounded-full bg-white/40'} />
          {connected ? 'Live' : 'Reconnecting…'}
          {!soundOn && <span className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1"><Icon name="volume" size={16} />Click the screen once to turn on sound</span>}
        </p>
      </footer>

      {flash && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-brand-900/85">
          <div className="mx-4 rounded-[40px] border-8 border-gold-400 bg-white px-6 py-[5vh] text-center shadow-2xl sm:px-[6vw]">
            <p className="over text-[clamp(16px,1.6vw,34px)] tracking-[0.16em] text-ink-600">Now calling</p>
            <p className="font-display text-[clamp(64px,11vw,220px)] leading-none font-extrabold tracking-tight text-brand-700">{flash.number}</p>
            <p className="mt-[2vh] inline-block rounded-full bg-gold-400 px-8 py-3 font-display text-[clamp(28px,3vw,60px)] leading-tight font-extrabold text-brand-900">
              {flash.windowNo ? `Window ${flash.windowNo}` : flash.service}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** Chime + spoken announcement, e.g. "Number C 0 1 2, window 1". */
function announce({ number, windowNo }) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [660, 880].forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      const at = ctx.currentTime + i * 0.4;
      g.gain.setValueAtTime(0.3, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.35);
      o.start(at); o.stop(at + 0.35);
    });
  } catch { /* no audio */ }
  try {
    const spoken = number.replace('-', ' ').split('').join(' ').replace(/\s+/g, ' ');
    const u = new SpeechSynthesisUtterance(`Number ${spoken}${windowNo ? `, window ${windowNo}` : ''}`);
    u.rate = 0.85;
    setTimeout(() => window.speechSynthesis?.speak(u), 900);
  } catch { /* no speech */ }
}
