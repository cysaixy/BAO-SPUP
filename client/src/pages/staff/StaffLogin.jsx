import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, setStaffSession } from '../../api.js';
import { HelpLink, Logo } from '../../components/Brand.jsx';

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

  const input = 'w-full rounded-lg border border-slate-300 px-3 py-2.5 focus:border-brand-700 focus:outline-none';
  return (
    <div className="spup-texture flex min-h-screen flex-col items-center justify-center border-b-4 border-gold-400 p-5">
    <div className="mb-6 flex flex-col items-center text-center">
      <Logo size={96} />
      <p className="mt-4 font-wordmark text-sm font-semibold tracking-wide text-gold-400">ST. PAUL UNIVERSITY</p>
      <p className="font-wordmark text-3xl font-bold tracking-wide text-gold-400">PHILIPPINES</p>
      <p className="mt-2 font-display text-xs font-semibold tracking-[0.2em] text-white/80">CARITAS. VERITAS. SCIENTIA.</p>
    </div>
    <main className="w-full max-w-sm rounded-2xl border-t-4 border-gold-400 bg-white p-6 shadow-xl">
      <div className="mb-5 text-center">
        <h1 className="font-display text-2xl font-extrabold text-brand-600">BAO Staff</h1>
        <p className="text-sm text-slate-600">Log in to manage your counter</p>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <input required placeholder="Username" autoComplete="username" className={input}
          value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
        <input required type="password" placeholder="Password" autoComplete="current-password" className={input}
          value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-brand-800 py-3 font-display font-semibold text-white hover:bg-brand-600 disabled:opacity-60">
          {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>
      <p className="mt-6 text-center"><HelpLink section="staff" /></p>
    </main>
    </div>
  );
}
