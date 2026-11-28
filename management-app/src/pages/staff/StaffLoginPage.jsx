import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Utensils, Lock, Mail, ArrowRight, Eye, EyeOff, Wand2, Crown, ClipboardList, CreditCard, ChefHat, ConciergeBell, Bike, Check, ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

import { AUTOFILL_ENABLED, AUTOFILL_ACCOUNTS } from '../../lib/demoCredentials';

const ROLE_ICONS = { crown: Crown, clipboard: ClipboardList, card: CreditCard, chef: ChefHat, concierge: ConciergeBell, bike: Bike };

export const StaffLoginPage = () => {
  const { login, loading } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [filled, setFilled] = useState('');

  const handleManualLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const res = await login(email, password);
      redirectToDashboard(res.user.role);
    } catch (err) {
      setErrorMsg(err.message || 'Login failed');
    }
  };

  // Auto password: pick a role and its email + password are filled in for you
  const autoFill = (acc) => {
    setErrorMsg('');
    setEmail(acc.email);
    setPassword(acc.password);
    setFilled(acc.role);
  };

  const redirectToDashboard = (role) => {
    switch (role) {
      case 'owner': navigate('/admin/owner'); break;
      case 'manager': navigate('/admin/manager'); break;
      case 'cashier': navigate('/admin/pos'); break;
      case 'kitchen': navigate('/admin/kds'); break;
      case 'waiter': navigate('/admin/waiter'); break;
      case 'rider': navigate('/admin/rider'); break;
      default: navigate('/admin/pos');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[radial-gradient(ellipse_at_top,#2e241d_0%,#16110e_55%,#0f0c0a_100%)] text-slate-100 flex flex-col justify-center items-center p-4 py-8"><div className="page-enter w-full max-w-md">
      <div className="max-w-md w-full">
        {/* Brand Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-brand-600 to-amber-500 shadow-xl shadow-brand-500/20 text-white mb-3">
            <Utensils className="w-7 h-7" />
          </div>
          <h1 className="brand-text text-4xl">
            GourmetHub</h1>
          <p className="font-nav text-[11px] uppercase tracking-[0.35em] text-gold-400 mt-1">Staff Portal
          </p>
          <p className="text-xs text-slate-400 mt-2">Unified Restaurant Management & POS System</p>
        </div>

        {/* Login Card */}
        <div className="bg-slate-800/90 rounded-3xl p-6 sm:p-8 border border-slate-700/80 shadow-2xl backdrop-blur-md">
          {errorMsg && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleManualLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                Staff Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. cashier@restaurant.com"
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-900/60 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setFilled(''); }}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-900/60 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
                />
                <button type="button" onClick={() => setShowPw(!showPw)} aria-label={showPw ? 'Hide password' : 'Show password'} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white">
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm shadow-lg shadow-brand-500/25 transition-all flex items-center justify-center gap-2 mt-2"
            >
              <span>{loading ? 'Authenticating...' : 'Sign In to Operations'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Auto password: one tap fills email + password for the chosen role */}
          {AUTOFILL_ENABLED && (
            <div className="mt-8 pt-6 border-t border-slate-700/80">
              <span className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider text-center mb-3">
                <Wand2 className="w-3.5 h-3.5 text-brand-400" /> Auto Password - tap a role to auto-fill
              </span>
              <div className="grid grid-cols-3 gap-2 text-xs">
                {AUTOFILL_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.role}
                    type="button"
                    onClick={() => autoFill(acc)}
                    className={`p-2 rounded-xl border font-semibold transition-all text-center ${
                      filled === acc.role
                        ? 'bg-brand-600/30 border-brand-500 text-white'
                        : 'bg-slate-700/60 hover:bg-brand-600/30 border-slate-600/60 hover:border-brand-500 text-slate-200'
                    }`}
                  >
                    {(() => { const I = ROLE_ICONS[acc.icon]; return I ? <I className="mr-1.5 inline h-3.5 w-3.5 -mt-0.5" /> : null; })()}{acc.label}
                  </button>
                ))}
              </div>
              {filled && <p className="text-[11px] text-emerald-400 text-center mt-3 font-semibold"><Check className="mr-1 inline h-3.5 w-3.5 -mt-0.5" />Filled in - now press “Sign In”.</p>}
            </div>
          )}
        </div>

        <div className="text-center mt-6 space-y-2">
          <Link to="/forgot-password" className="block text-xs font-semibold text-slate-400 hover:text-white transition-colors">
            Forgot password?
          </Link>
          {import.meta.env.VITE_WEBSITE_URL && (
            <a href={`${import.meta.env.VITE_WEBSITE_URL}/login`} className="block text-xs font-semibold text-slate-400 hover:text-white transition-colors">
              Customer? Sign in on the website <ArrowRight className="inline h-3.5 w-3.5 -mt-0.5" />
            </a>
          )}
          {import.meta.env.VITE_WEBSITE_URL && (
            <a href={import.meta.env.VITE_WEBSITE_URL} className="block text-xs font-semibold text-slate-400 hover:text-white transition-colors">
              <ArrowLeft className="inline h-3.5 w-3.5 -mt-0.5 mr-1" />Return to Customer Website
            </a>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};
