import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, setStaffSession } from '../../api.js';
import { HelpLink, Lockup } from '../../components/Brand.jsx';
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
      <aside className="relative overflow-hidden border-b-[3px] border-gold-400 bg-brand-800 px-5 py-4 lg:flex lg:w-[43%] lg:max-w-[620px] lg:flex-col lg:justify-between lg:border-b-0 lg:px-16 lg:py-14">
        <img src="/icon-512.png" alt="" aria-hidden
          className="pointer-events-none absolute -right-36 -bottom-36 hidden size-[560px] opacity-[0.07] select-none lg:block" />
        <div className="relative"><Lockup /></div>
        <div className="relative hidden lg:block">
          <p className="over text-gold-400">BAO Queue</p>
          <h1 className="mt-3 font-display text-[44px] leading-[52px] font-extrabold tracking-tight text-white">For BAO staff and administrators</h1>
          <p className="mt-4 max-w-md text-lg leading-7 text-white/75">Call the next client, keep the TV display in sync, and see today's queue at a glance.</p>
        </div>
        <p className="over relative hidden text-[11px] tracking-[0.2em] text-gold-400 lg:block">Caritas · Veritas · Scientia</p>
      </aside>

      <main className="flex flex-1 items-center justify-center px-5 py-10">
        <form onSubmit={submit} className="w-full max-w-[420px] space-y-5">
          <div>
            <h1 className="font-display text-[28px] leading-[34px] font-extrabold tracking-tight">Sign in</h1>
            <p className="mt-1.5 text-ink-600">Use the account the BAO administrator gave you.</p>
          </div>
          <label className="block">
            <span className="field-label">Username</span>
            <input required autoComplete="username" className="input" autoFocus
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
            Forgot your password? Ask the BAO administrator. · <HelpLink section="staff">How it works</HelpLink>
          </p>
        </form>
      </main>
    </div>
  );
}
