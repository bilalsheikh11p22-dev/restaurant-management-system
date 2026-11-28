import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Eye, EyeOff, Wand2 } from 'lucide-react';
import { useCustomer } from '../context/CustomerContext';

// Auto password: fills the demo customer created by the backend seed. Set VITE_AUTOFILL_LOGIN=false in production.
const AUTOFILL = import.meta.env.VITE_AUTOFILL_LOGIN !== 'false';
const DEMO = { identifier: 'customer@restaurant.com', password: 'Customer123!' };

const generatePassword = () => {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%&*?'];
  const all = sets.join('');
  const rnd = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
  const chars = sets.map((s) => s[rnd(s.length)]);
  while (chars.length < 12) chars.push(all[rnd(all.length)]);
  for (let i = chars.length - 1; i > 0; i -= 1) { const j = rnd(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
};

export const LoginPage = () => {
  const { customer, login, register } = useCustomer();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from && location.state.from !== '/login' ? location.state.from : '/my-orders';
  const needLogin = !!location.state?.reason;
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ identifier: '', password: '', name: '', email: '', phone: '' });
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => { document.title = mode === 'login' ? 'Sign in' : 'Create account'; }, [mode]);
  useEffect(() => { if (customer) navigate(from, { replace: true }); }, [customer, navigate, from]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      if (mode === 'login') await login(f.identifier.trim(), f.password);
      else await register({ name: f.name, email: f.email || undefined, phone: f.phone || undefined, password: f.password });
      navigate(from, { replace: true });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const autoFill = () => { setF({ ...f, ...DEMO }); setShowPw(false); setNote('Demo customer filled in - press “Sign in”.'); setError(''); };
  const autoGenerate = () => { setF({ ...f, password: generatePassword() }); setShowPw(true); setNote('Strong password generated - note it down before you continue.'); };

  return (
    <div className="container-x pb-24 pt-32">
      <div className="mx-auto max-w-md rounded-[2rem] bg-white p-8 shadow-soft ring-1 ring-ink-900/5">
        <h1 className="font-serif text-3xl">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
        <p className="mt-1 text-sm text-ink-600">{mode === 'login' ? 'Sign in to see your orders and check out faster.' : 'Save your details and track every order.'}</p>
        {needLogin && <p role="status" className="mt-4 rounded-xl bg-gold-500/15 p-3 text-xs font-semibold text-gold-700">Add to cart aur order confirm karne ke liye pehle sign in karein.</p>}

        <div className="mt-6 grid grid-cols-2 rounded-full bg-cream-100 p-1 text-sm font-semibold">
          {[['login', 'Sign in'], ['register', 'Sign up']].map(([k, l]) => <button key={k} type="button" onClick={() => { setMode(k); setError(''); setNote(''); }} className={`rounded-full py-2 ${mode === k ? 'bg-ink-900 text-gold-400' : 'text-ink-600'}`}>{l}</button>)}
        </div>

        <form onSubmit={submit} className="mt-6 space-y-4">
          {mode === 'register' && (
            <>
              <label className="block text-sm font-semibold">Full name<input className="field mt-1" required value={f.name} onChange={set('name')} autoComplete="name" /></label>
              <label className="block text-sm font-semibold">Email<input className="field mt-1" type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
              <label className="block text-sm font-semibold">Phone<input className="field mt-1" type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" placeholder="+92 3xx xxxxxxx" /></label>
              <p className="-mt-2 text-[11px] text-ink-600">Email or phone - at least one is required.</p>
            </>
          )}
          {mode === 'login' && <label className="block text-sm font-semibold">Email or phone<input className="field mt-1" required value={f.identifier} onChange={set('identifier')} autoComplete="username" /></label>}
          <label className="block text-sm font-semibold">Password
            <div className="relative mt-1">
              <input className="field !pr-11" required minLength={mode === 'register' ? 8 : undefined} type={showPw ? 'text' : 'password'} value={f.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
              <button type="button" onClick={() => setShowPw(!showPw)} aria-label={showPw ? 'Hide password' : 'Show password'} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-600">{showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
            </div>
          </label>

          {mode === 'register' && <button type="button" onClick={autoGenerate} className="flex items-center gap-2 text-xs font-semibold text-gold-700 underline"><Wand2 className="h-3.5 w-3.5" />Auto-generate a strong password</button>}
          {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          {note && <p className="rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">{note}</p>}
          <button className="btn-gold w-full" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
        </form>

        {AUTOFILL && mode === 'login' && (
          <div className="mt-6 border-t border-ink-900/10 pt-5 text-center">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-600">Auto password</p>
            <button type="button" onClick={autoFill} className="btn-outline mt-3 w-full !py-2.5"><Wand2 className="h-4 w-4" />Auto-fill customer login</button>
          </div>
        )}
        <p className="mt-6 text-center text-xs text-ink-600"><Link to="/menu" className="font-semibold underline">Back to menu</Link></p>
      </div>
    </div>
  );
};
