import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { API_URL } from '../lib/api';
import { useAuth } from '../context/AuthProvider';

export default function SetPasswordPage() {
  const nav = useNavigate();
  const loc = useLocation();
  const { session, refreshProfile, authReady } = useAuth();
  const isFirst = new URLSearchParams(loc.search).has('first');

  const [currentPw, setCurrentPw] = useState('');
  const [pw, setPw] = useState('');
  const [cpw, setCpw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [saving, setSaving] = useState(false);


  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!session?.token) return;
    if (currentPw.length < 1) return setErr('Current password is required.');
    if (pw.length < 8) return setErr('New password must be at least 8 characters.');
    if (pw !== cpw) return setErr('Passwords do not match.');

    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/auth/change-password`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ current_password: currentPw, new_password: pw }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(json.error || 'Failed to update password');
        setSaving(false);
        return;
      }

      await refreshProfile();
      setOk(true);
      setTimeout(() => nav('/', { replace: true }), 800);
    } catch (e) {
      setErr('Failed to update password');
    }
    setSaving(false);
  }

  if (!authReady) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50">
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100 text-sm">Preparing…</div>
      </div>
    );
  }

  if (!session?.token) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50">
        <div className="w-full max-w-lg rounded-2xl bg-white p-8 shadow-xl ring-1 ring-slate-100 text-center">
          <p className="mb-4 text-slate-600">{err || 'Please log in first.'}</p>
          <a
            href="/login"
            className="inline-block rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Go to login
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-h-screen place-items-center bg-slate-50">
      <form onSubmit={onSubmit} className="w-full max-w-lg rounded-2xl bg-white p-8 shadow-xl ring-1 ring-slate-100">
        <h1 className="mb-2 text-2xl font-bold text-slate-900">Set a new password</h1>
        <p className="mb-6 text-sm text-slate-500">
          {isFirst ? 'Welcome to Mojito People. ' : ''}
          Enter your current password and your new password below.
        </p>

        <label className="mb-1 block text-xs font-medium text-slate-600">Current password</label>
        <input
          type="password"
          value={currentPw}
          onChange={(e) => setCurrentPw(e.target.value)}
          className="mb-3 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
          required
        />

        <label className="mb-1 block text-xs font-medium text-slate-600">New password</label>
        <input
          type="password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          className="mb-3 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
          required
        />

        <label className="mb-1 block text-xs font-medium text-slate-600">Confirm new password</label>
        <input
          type="password"
          value={cpw}
          onChange={(e) => setCpw(e.target.value)}
          className="mb-4 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
          required
        />

        {err && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
        {ok && <div className="mb-4 rounded-lg bg-mint-50 px-3 py-2 text-sm text-mint-700">Password updated.</div>}

        <button
          disabled={saving}
          className="mt-1 w-full rounded-xl bg-brand-600 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          type="submit"
        >
          {saving ? 'Saving…' : 'Update password'}
        </button>
      </form>
    </div>
  );
}
