import { useState } from 'react';
import { Link } from 'react-router-dom';

/** SPUP logo. Put the official file at client/public/spup-logo.png; until then a seal placeholder shows. */
export function Logo({ size = 48 }) {
  const [missing, setMissing] = useState(false);
  if (missing) {
    return (
      <div style={{ width: size, height: size }} aria-label="SPUP"
        className="flex shrink-0 items-center justify-center rounded-full border-2 border-gold-400 bg-gold-400 font-wordmark text-[0.6rem] font-bold tracking-wide text-brand-800 ring-2 ring-white/70">
        SPUP
      </div>
    );
  }
  return <img src="/spup-logo.png" alt="St. Paul University Philippines" width={size} height={size}
    onError={() => setMissing(true)} className="shrink-0 object-contain" style={{ width: size, height: size }} />;
}

/** Logo + "ST. PAUL UNIVERSITY / PHILIPPINES" wordmark, as on spup.edu.ph */
export function Wordmark({ size = 52, gold = false }) {
  return (
    <Link to="/" className="flex items-center gap-3">
      <Logo size={size} />
      <span className={`font-wordmark leading-none ${gold ? 'text-gold-400' : 'text-white'}`}>
        <span className="block text-[0.8rem] font-semibold tracking-wide">ST. PAUL UNIVERSITY</span>
        <span className="block text-[1.35rem] font-bold tracking-wide">PHILIPPINES</span>
      </span>
    </Link>
  );
}

/** SPUP-style top bar, then a white title strip with the page title in green. */
export function BrandHeader({ title = 'BAO Queue', subtitle = 'Business Affairs Office', right = null, wide = false }) {
  const width = wide ? 'max-w-5xl' : 'max-w-md';
  return (
    <>
      <header className="spup-texture shadow-md">
        <div className={`mx-auto flex items-center justify-between gap-3 px-5 py-4 ${width}`}>
          <Wordmark />
          {right}
        </div>
      </header>
      <div className={`mx-auto px-5 pt-5 ${width}`}>
        <h1 className="text-3xl font-normal text-brand-600">{title}</h1>
        <p className="mt-1 text-sm text-[#526840]/80">{subtitle}</p>
      </div>
    </>
  );
}

/** Green footer with office details and a gold rule, as on spup.edu.ph */
export function BrandFooter() {
  return (
    <footer className="mt-12">
      <div className="spup-texture px-5 py-10 text-center text-white">
        <div className="mx-auto flex max-w-md flex-col items-center gap-4">
          <Wordmark size={64} gold />
          <p className="text-sm text-white/90">Business Affairs Office · Assessment, Cashiering, Check Releasing and Payroll</p>
          <h2 className="font-display text-xl font-extrabold tracking-wide text-gold-400">CONTACT DETAILS</h2>
          <ul className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-white">
            <li className="flex items-center gap-2"><Icon d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" />
              <a href="tel:+63783961987" className="hover:text-gold-300">(078) 396-1987 to 396-1994</a></li>
            <li className="flex items-center gap-2"><Icon d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4-8 5-8-5V6l8 5 8-5z" />
              <a href="mailto:spupadmin@spup.edu.ph" className="hover:text-gold-300">spupadmin@spup.edu.ph</a></li>
            <li className="flex items-center gap-2"><Icon d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" />
              Tuguegarao City, Cagayan 3500</li>
          </ul>
          <a href="https://spup.edu.ph" target="_blank" rel="noreferrer" className="text-xs text-gold-300 underline">spup.edu.ph</a>
        </div>
      </div>
      <div className="border-t-4 border-gold-400 bg-[#1b1b1b] px-5 py-3 text-center text-xs text-white/70">
        CARITAS. VERITAS. SCIENTIA. · BAO Queue
      </div>
    </footer>
  );
}

function Icon({ d }) {
  return <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-gold-400" aria-hidden="true"><path d={d} /></svg>;
}

export function HelpLink({ section, className = '' }) {
  return <Link to={`/help${section ? `#${section}` : ''}`} className={`text-sm text-brand-600 underline ${className}`}>How does this work?</Link>;
}
