import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Logo } from '../components/Brand.jsx';
import Icon from '../components/Icon.jsx';

// Fixed QR poster to print and post at the BAO. It points to the take-a-number page.
// Set VITE_PUBLIC_URL to the deployed address (e.g. https://bao-queue.vercel.app) before printing the real poster.
const TARGET = import.meta.env.VITE_PUBLIC_URL || window.location.origin;
const exact = 'print:[-webkit-print-color-adjust:exact] print:[print-color-adjust:exact]';

export default function QrPoster() {
  const [src, setSrc] = useState('');
  useEffect(() => {
    QRCode.toDataURL(TARGET, { width: 720, margin: 0, color: { dark: '#004924', light: '#ffffff' } }).then(setSrc);
  }, []);

  return (
    <div className="min-h-dvh bg-ink-100 p-6 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="text-sm text-ink-600">Poster for the BAO entrance. Link: <b className="text-ink-900">{TARGET}</b></p>
        <button onClick={() => window.print()} className="btn btn-primary btn-md"><Icon name="printer" size={18} />Print</button>
      </div>

      <article className={`mx-auto flex aspect-[210/297] max-w-[210mm] flex-col overflow-hidden rounded-xl bg-white text-center shadow-raised print:h-[297mm] print:rounded-none print:shadow-none ${exact}`}>
        <header className="flex flex-col items-center gap-2 border-b-[10px] border-gold-400 bg-brand-800 px-10 pt-8 pb-7">
          <Logo size={100} />
          <p className="mt-1 font-wordmark text-[clamp(22px,4.5vw,36px)] leading-tight text-gold-400">St. Paul University Philippines</p>
          <p className="font-display text-sm font-semibold tracking-[0.28em] text-white">BUSINESS AFFAIRS OFFICE</p>
        </header>

        <div className="flex flex-1 flex-col items-center px-[7%] pt-8">
          <p className="over text-sm text-gold-800">No need to line up</p>
          <h1 className="mt-1.5 font-display text-[clamp(32px,6vw,46px)] leading-[1.13] font-extrabold tracking-tight text-brand-700">Scan to get<br />your number</h1>
          <p className="mt-2.5 text-lg text-ink-600">Take your BAO queue number on your phone, then wait anywhere.</p>
          {src && (
            <div className="mt-6 rounded-[28px] border-8 border-gold-400 bg-white p-4">
              <img src={src} alt={`QR code that opens ${TARGET}`} className="block size-[min(62mm,52vw)]" />
            </div>
          )}
          <ol className="mt-6 grid w-full grid-cols-3 gap-4 text-left">
            {[
              ['Scan', 'Point your phone camera at the code.'],
              ['Fill in', 'Choose the counter, add your name and ID.'],
              ['Come back', "Return when your phone says it's almost time."],
            ].map(([h, b], i) => (
              <li key={h} className="rounded-[18px] bg-brand-50 p-4">
                <span className="mb-2.5 flex size-8 items-center justify-center rounded-full bg-brand-800 font-display text-[15px] font-extrabold text-gold-400">{i + 1}</span>
                <b className="font-display text-base font-bold text-brand-800">{h}</b>
                <p className="mt-1 text-[13px] leading-[18px] text-ink-600">{b}</p>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-ink-600">No phone? Ask the BAO counter and staff will give you a number.</p>
        </div>

        <footer className="bg-brand-900 py-4">
          <span className="over text-[11px] tracking-[0.2em] text-gold-400">Caritas · Veritas · Scientia</span>
        </footer>
      </article>
    </div>
  );
}
