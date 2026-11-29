import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { Logo } from '../components/Brand.jsx';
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
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#f4f7f5]" onClick={() => setSoundOn(true)}>
      <header className="spup-texture flex items-center justify-between border-b-8 border-gold-400 px-8 py-4 text-white">
        <div className="flex items-center gap-4">
          <Logo size={72} />
          <div className="font-wordmark leading-none">
            <p className="text-lg font-semibold">ST. PAUL UNIVERSITY</p>
            <p className="text-3xl font-bold">PHILIPPINES</p>
          </div>
          <p className="ml-6 border-l-2 border-gold-400 pl-6 font-display text-2xl font-extrabold tracking-wide text-gold-400">
            BUSINESS AFFAIRS OFFICE
          </p>
        </div>
        <div className="text-right">
          <p className="font-display text-4xl font-extrabold tabular-nums">{clock.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
          <p className="text-sm text-white/80">{clock.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        </div>
      </header>

      <main className="grid flex-1 gap-5 p-6" style={{ gridTemplateColumns: `repeat(${Math.max(services.length, 1)}, minmax(0, 1fr))` }}>
        {services.map((s) => (
          <section key={s.serviceId} className="flex flex-col overflow-hidden rounded-3xl bg-white shadow-lg">
            <h2 className="bg-brand-800 px-4 py-3 text-center font-display text-2xl font-extrabold uppercase tracking-wide text-gold-400">{s.service}</h2>
            <div className="flex flex-1 flex-col items-center justify-center px-4 py-6">
              <p className="text-lg font-semibold uppercase tracking-widest text-slate-500">Now serving</p>
              {s.atWindows.length ? s.atWindows.slice(0, 3).map((c) => (
                <div key={c.number} className="text-center">
                  <p className={`font-display font-extrabold text-brand-700 ${s.atWindows.length > 1 ? 'text-6xl' : 'text-8xl'}`}>{c.number}</p>
                  {c.windowNo && <p className="text-xl font-bold text-gold-700">Window {c.windowNo}</p>}
                </div>
              )) : <p className="font-display text-7xl font-extrabold text-slate-300">{s.nowServing ?? '—'}</p>}
              {s.windowsOnBreak?.length > 0 && (
                <p className="mt-4 rounded-full bg-amber-100 px-4 py-1 text-lg font-semibold text-amber-900">
                  {s.windowsOnBreak.length === 1 ? 'Window' : 'Windows'} {s.windowsOnBreak.join(', ')} on break
                </p>
              )}
            </div>
            <div className="border-t-4 border-gold-400 bg-brand-50 px-4 py-4">
              <p className="mb-2 text-center text-sm font-semibold uppercase tracking-widest text-slate-500">Next</p>
              <div className="flex justify-center gap-3">
                {s.next.length ? s.next.map((n) => (
                  <span key={n} className="rounded-xl bg-white px-3 py-1 font-display text-2xl font-bold text-brand-800 shadow-sm">{n}</span>
                )) : <span className="text-slate-400">No one waiting</span>}
              </div>
              <p className="mt-2 text-center text-sm text-slate-500">{s.waiting} waiting</p>
            </div>
          </section>
        ))}
      </main>

      <footer className="flex items-center justify-between bg-[#1b1b1b] px-8 py-3 text-white">
        <p className="text-lg">{data?.notice}</p>
        <p className="text-sm text-white/60">
          {connected ? '● Live' : 'Reconnecting…'}{!soundOn && ' · Click the screen once to turn on sound'}
        </p>
      </footer>

      {flash && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center bg-brand-900/85">
          <div className="animate-pulse rounded-3xl border-8 border-gold-400 bg-white px-20 py-12 text-center shadow-2xl">
            <p className="text-2xl font-semibold uppercase tracking-widest text-slate-500">Now calling</p>
            <p className="font-display text-[10rem] font-extrabold leading-none text-brand-700">{flash.number}</p>
            <p className="mt-2 text-4xl font-bold text-gold-700">{flash.windowNo ? `Window ${flash.windowNo}` : flash.service}</p>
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
