import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Logo } from '../components/Brand.jsx';

// Fixed QR poster to print and post at the BAO. It points to the take-a-number page.
// Set VITE_PUBLIC_URL to the deployed address (e.g. https://bao-queue.vercel.app) before printing the real poster.
const TARGET = import.meta.env.VITE_PUBLIC_URL || window.location.origin;

export default function QrPoster() {
  const [src, setSrc] = useState('');
  useEffect(() => {
    QRCode.toDataURL(TARGET, { width: 720, margin: 1, color: { dark: '#004924', light: '#ffffff' } }).then(setSrc);
  }, []);

  return (
    <div className="min-h-screen bg-slate-100 p-6 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-[210mm] items-center justify-between print:hidden">
        <p className="text-sm text-slate-600">Poster for the BAO entrance. Link: <b>{TARGET}</b></p>
        <button onClick={() => window.print()} className="rounded-lg bg-brand-800 px-4 py-2 font-semibold text-white">Print</button>
      </div>

      <article className="mx-auto flex max-w-[210mm] flex-col items-center overflow-hidden rounded-xl bg-white text-center shadow-lg print:rounded-none print:shadow-none">
        <header className="spup-texture flex w-full flex-col items-center gap-2 border-b-8 border-gold-400 px-8 py-8 print:[-webkit-print-color-adjust:exact] print:[print-color-adjust:exact]">
          <Logo size={110} />
          <p className="font-wordmark text-lg font-semibold tracking-wide text-gold-400">ST. PAUL UNIVERSITY</p>
          <p className="-mt-2 font-wordmark text-4xl font-bold tracking-wide text-gold-400">PHILIPPINES</p>
          <p className="font-display text-sm font-semibold tracking-[0.25em] text-white">BUSINESS AFFAIRS OFFICE</p>
        </header>

        <div className="px-10 py-8">
          <h1 className="font-display text-5xl font-extrabold text-brand-600">SCAN TO GET<br />YOUR NUMBER</h1>
          <p className="mt-3 text-lg text-slate-700">No need to line up. Get your queue number on your phone.</p>
          {src && <img src={src} alt="QR code to the BAO Queue" className="mx-auto my-6 w-[95mm] rounded-xl border-8 border-gold-400 p-2" />}
          <ol className="mx-auto grid max-w-xl grid-cols-3 gap-4 text-left text-sm">
            {[
              ['Scan', 'Open your phone camera and scan the code.'],
              ['Fill in', 'Choose the service and enter your name and ID.'],
              ['Go & come back', 'Watch your number on your phone. Come back when it\'s near.'],
            ].map(([h, b], i) => (
              <li key={h} className="rounded-lg bg-brand-50 p-3">
                <span className="mb-1 flex h-7 w-7 items-center justify-center rounded-full bg-brand-800 font-bold text-gold-400">{i + 1}</span>
                <b className="text-brand-800">{h}</b>
                <p className="text-slate-700">{b}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-sm text-slate-600">No phone? Please approach the BAO counter and staff will give you a number.</p>
        </div>
        <footer className="w-full border-t-4 border-gold-400 bg-[#1b1b1b] py-3 text-xs tracking-widest text-white/80 print:[-webkit-print-color-adjust:exact] print:[print-color-adjust:exact]">
          CARITAS. VERITAS. SCIENTIA.
        </footer>
      </article>
    </div>
  );
}
