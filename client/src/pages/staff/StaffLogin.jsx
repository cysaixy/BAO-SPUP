import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, setStaffSession } from '../../api.js';
import { Lockup, Motto } from '../../components/Brand.jsx';
import Icon from '../../components/Icon.jsx';

/** What staff can do, listed on the green panel (desktop only). */
const FEATURES = [
  ['volume', 'Call the next client', "One tap calls the number on the TV and on the payer's phone."],
  ['monitor', 'Keep the TV display in sync', 'Numbers and windows update by themselves.'],
  ['chart', "See today's reports", 'Waiting times, numbers served and ratings, for administrators.'],
];

export default function StaffLogin() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      setStaffSession(await api('/auth/login', { method: 'POST', body: form }));
      navigate('/staff');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // Red outline on both fields after a failed sign-in
  const fieldState = error ? 'border-danger-600 focus:border-danger-600 focus:ring-danger-600/15' : '';

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <aside className="relative overflow-hidden border-b-[3px] border-gold-400 bg-brand-800 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-4 max-lg:sticky max-lg:top-0 max-lg:z-40 lg:flex lg:w-[43%] lg:max-w-155 lg:flex-col lg:justify-between lg:border-b-0 lg:px-16 lg:py-14">
        <img src="/spup-logo.png" alt="" aria-hidden
          className="pointer-events-none absolute -right-36 -bottom-36 hidden size-140 opacity-[0.07] select-none lg:block" />
        <div className="relative"><Lockup /></div>
        <div className="relative hidden lg:block">
          <p className="over text-gold-400">BAO Queue</p>
          <h1 className="mt-3 font-display text-[44px] leading-13 font-extrabold tracking-tight text-white">For BAO staff and administrators</h1>
          <ul className="mt-10 space-y-5">
            {FEATURES.map(([icon, title, text]) => (
              <li key={title} className="flex items-start gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-gold-400"><Icon name={icon} size={22} /></span>
                <span>
                  <span className="block text-[17px] leading-6 font-semibold text-white">{title}</span>
                  <span className="mt-0.5 block text-[15px] leading-5.5 text-white/70">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <Motto className="relative hidden justify-start! lg:flex" />
      </aside>

      <main className="flex flex-1 flex-col px-5 pt-7 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-8 lg:items-center lg:justify-center lg:gap-6 lg:py-10">
        <form onSubmit={submit} className="mx-auto w-full max-w-105 space-y-5 lg:mx-0 lg:max-w-115 lg:rounded-[20px] lg:border lg:border-ink-200 lg:bg-white lg:p-10 lg:shadow-raised">
          <div>
            <p className="over flex items-center gap-1.5 text-gold-800"><Icon name="lock" size={14} />BAO staff</p>
            <h1 className="mt-2 font-display text-[28px] leading-8.5 font-extrabold tracking-tight">Sign in</h1>
            <p className="mt-1.5 text-[17px] leading-6.5 text-ink-600">Use the account the BAO administrator gave you.</p>
          </div>

          <div>
            <label htmlFor="staff-username" className="field-label">Username</label>
            <div className="relative">
              <Icon name="user" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-400" />
              <input id="staff-username" required autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus
                enterKeyHint="next" disabled={busy} aria-invalid={error ? true : undefined} placeholder="e.g. jdelacruz"
                className={`input pl-11 ${fieldState}`}
                value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
            </div>
          </div>

          <div>
            <label htmlFor="staff-password" className="field-label">Password</label>
            <div className="relative">
              <Icon name="lock" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-400" />
              <input id="staff-password" required type={showPassword ? 'text' : 'password'} autoComplete="current-password"
                enterKeyHint="go" disabled={busy} aria-invalid={error ? true : undefined} placeholder="Your password"
                className={`input pr-13 pl-11 ${fieldState}`}
                value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <button type="button" disabled={busy} onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}
                className={`absolute top-1/2 right-1.5 flex size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[10px] focus-visible:ring-2 focus-visible:ring-brand-700 focus-visible:outline-none disabled:cursor-not-allowed disabled:text-ink-400 ${showPassword ? 'bg-ink-100 text-ink-900' : 'text-ink-600 hover:bg-ink-100'}`}>
                <Icon name={showPassword ? 'eye-off' : 'eye'} />
              </button>
            </div>
          </div>

          {error && <p role="alert" className="notice notice-error text-sm leading-5"><Icon name="alert" /><span>{error}</span></p>}

          <button disabled={busy} className="btn btn-primary w-full disabled:bg-brand-800 disabled:opacity-100">
            {busy ? <><Icon name="loader" className="animate-spin motion-reduce:animate-none" />Signing in…</> : 'Sign in'}
          </button>
          <p className="text-center text-[13px] leading-5 text-ink-600">Forgot your password? Ask the BAO administrator.</p>
        </form>

        {/* Way back for payers who opened this page by mistake: a card at the bottom on phones, a text link on desktop */}
        <div className="mx-auto mt-auto w-full max-w-105 pt-6 sm:mt-0 sm:pt-8 lg:hidden">
          <Link to="/" className="flex items-center gap-3 rounded-[14px] border border-ink-200 bg-white py-3 pr-3 pl-3.5 hover:border-ink-300 focus-visible:ring-4 focus-visible:ring-brand-700/20 focus-visible:outline-none">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon name="ticket" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] leading-4.5 text-ink-600">Not BAO staff?</span>
              <span className="block text-[15px] leading-5 font-semibold text-brand-700">Take a queue number</span>
            </span>
            <Icon name="chevron-right" className="text-brand-700" />
          </Link>
        </div>
        <Link to="/" className="hidden items-center gap-1.5 rounded-md text-[15px] leading-5.5 text-ink-600 focus-visible:ring-2 focus-visible:ring-brand-700 focus-visible:outline-none lg:flex">
          Not BAO staff? <span className="font-semibold text-brand-700 underline-offset-3 hover:underline">Take a queue number</span><Icon name="chevron-right" size={18} className="text-brand-700" />
        </Link>
      </main>
    </div>
  );
}
