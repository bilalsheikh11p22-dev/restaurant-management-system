import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { inputCls, Btn } from '../../components/ui';

export const ForgotPasswordPage = () => {
  const [params] = useSearchParams();
  const resetToken = params.get('token');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(resetToken || '');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [devToken, setDevToken] = useState('');
  const resetMode = !!token;

  const post = async (url, body) => {
    setErr(''); setMsg('');
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Request failed');
    return data;
  };

  const requestReset = async (e) => {
    e.preventDefault();
    try { const d = await post('/api/v1/auth/forgot-password', { email }); setMsg(d.message); if (d.devToken) setDevToken(d.devToken); } catch (x) { setErr(x.message); }
  };
  const doReset = async (e) => {
    e.preventDefault();
    try { const d = await post('/api/v1/auth/reset-password', { token, newPassword: password }); setMsg(d.message); } catch (x) { setErr(x.message); }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 text-white">
      <div className="w-full max-w-sm bg-slate-800 border border-slate-700 rounded-3xl p-7 space-y-4">
        <h1 className="text-lg font-extrabold">{resetMode ? 'Choose a new password' : 'Reset your password'}</h1>
        {msg && <p className="text-xs text-emerald-400">{msg}</p>}
        {err && <p className="text-xs text-rose-400">{err}</p>}
        {devToken && <p className="text-[11px] text-amber-300 break-all">Development only - no email provider is connected. Reset token: <button className="underline" onClick={() => setToken(devToken)}>{devToken}</button></p>}
        {!resetMode ? (
          <form onSubmit={requestReset} className="space-y-3">
            <input type="email" required className={inputCls} placeholder="Staff email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Btn className="w-full" type="submit">Send reset link</Btn>
          </form>
        ) : (
          <form onSubmit={doReset} className="space-y-3">
            <input required className={inputCls} placeholder="Reset token" value={token} onChange={(e) => setToken(e.target.value)} />
            <input type="password" required minLength={8} className={inputCls} placeholder="New password (min 8 characters)" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            <Btn className="w-full" type="submit">Update password</Btn>
          </form>
        )}
        <Link to="/login" className="block text-center text-xs text-slate-400 hover:text-white"><ArrowLeft className="mr-1 inline h-3.5 w-3.5 -mt-0.5" />Back to sign in</Link>
      </div>
    </div>
  );
};
