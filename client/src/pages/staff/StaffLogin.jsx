import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, setStaffSession } from '../../api.js';
import { HelpLink, Lockup, Motto } from '../../components/Brand.jsx';
import Icon from '../../components/Icon.jsx';

export default function StaffLogin() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <aside className="relative overflow-hidden border-b-[3px] border-gold-400 bg-brand-800 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-4 lg:flex lg:w-[43%] lg:max-w-155 lg:flex-col lg:justify-between lg:border-b-0 lg:px-16 lg:py-14">
        <img src="/spup-logo.png" alt="" aria-hidden
          className="pointer-events-none absolute -right-36 -bottom-36 hidden size-140 opacity-[0.07] select-none lg:block" />
        <div className="relative"><Lockup /></div>
        <div className="relative hidden lg:block">
          <p className="over text-gold-400">BAO Queue</p>
          <h1 className="mt-3 font-display text-[44px] leading-13 font-extrabold tracking-tight text-white">For BAO staff and administrators</h1>
          <p className="mt-4 max-w-md text-lg leading-7 text-white/75">Call the next client, keep the TV display in sync, and see today's queue at a glance.</p>
        </div>
        <Motto className="relative hidden justify-start! lg:flex" />
      </aside>

      <main className="flex flex-1 items-center justify-center px-5 py-10">
        <form onSubmit={submit} className="w-full max-w-105 space-y-5">
          <div>
            <h1 className="font-display text-[28px] leading-8.5 font-extrabold tracking-tight">Sign in</h1>
            <p className="mt-1.5 text-ink-600">Use the account the BAO administrator gave you.</p>
          </div>
          <label className="block">
            <span className="field-label">Username</span>
            <input required autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="input" autoFocus
              value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
          </label>
          <label className="block">
            <span className="field-label">Password</span>
            <input required type="password" autoComplete="current-password" className="input"
              value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </label>
          {error && <p role="alert" className="notice notice-error"><Icon name="x" size={18} /><span>{error}</span></p>}
          <button disabled={busy} className="btn btn-primary w-full">{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="text-center text-[13px] leading-5 text-ink-600">
            Forgot your password? Ask the BAO administrator.
            <span className="mt-2 block"><HelpLink section="staff">How it works</HelpLink></span>
          </p>
        </form>
      </main>
    </div>
  );
}
