import { useEffect, useState } from 'react';
import { api } from '../api.js';
import Icon from './Icon.jsx';

/** Staff and admin change their own password (dialog; a bottom sheet on phones). */
export default function ChangePassword({ onClose }) {
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  async function submit(e) {
    e.preventDefault();
    if (f.newPassword !== f.confirm) return setError('The new passwords do not match');
    setBusy(true); setError('');
    try {
      await api('/auth/password', { method: 'POST', auth: true, body: { currentPassword: f.currentPassword, newPassword: f.newPassword } });
      onClose('Password changed. Use the new one next time you sign in.');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="pw-title" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-brand-900/60 sm:items-center sm:p-6">
      <form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-t-3xl bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-raised sm:rounded-3xl sm:pb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="pw-title" className="font-display text-xl font-bold">Change my password</h2>
            <p className="mt-1 text-[13px] text-ink-600">Use 8 or more characters. You'll use it the next time you sign in.</p>
          </div>
          <button type="button" onClick={() => onClose()} aria-label="Close" className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-ink-100"><Icon name="x" /></button>
        </div>
        <label className="block"><span className="field-label">Current password</span>
          <input required autoFocus type="password" autoComplete="current-password" className="input" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} /></label>
        <label className="block"><span className="field-label">New password</span>
          <input required type="password" minLength={8} autoComplete="new-password" className="input" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} /></label>
        <label className="block"><span className="field-label">Type the new password again</span>
          <input required type="password" minLength={8} autoComplete="new-password" className="input" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></label>
        {error && <p role="alert" className="notice notice-error"><Icon name="x" size={18} /><span>{error}</span></p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => onClose()} className="btn btn-neutral">Cancel</button>
          <button disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : 'Change password'}</button>
        </div>
      </form>
    </div>
  );
}
