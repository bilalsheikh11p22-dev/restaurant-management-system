import React, { useEffect } from 'react';
import { Star, Sparkle } from 'lucide-react';

export const Card = ({ title, action, children, className = '' }) => (
  <section className={`bg-slate-800/60 border border-slate-700/70 rounded-2xl shadow-soft transition-colors hover:border-gold-500/30 ${className}`}>
    {(title || action) && (
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-slate-700/70">
        <h3 className="font-serif text-base font-semibold text-cream-50 tracking-wide">{title}</h3>
        {action}
      </header>
    )}
    <div className="p-4 sm:p-5">{children}</div>
  </section>
);

export const Stat = ({ label, value, hint, tone = 'default' }) => {
  const tones = { default: 'text-white', good: 'text-emerald-400', warn: 'text-amber-400', bad: 'text-rose-400' };
  return (
    <div className="bg-slate-800/60 border border-slate-700/70 border-t-2 border-t-gold-500/60 rounded-2xl p-4 shadow-soft transition hover:-translate-y-0.5">
      <p className="font-nav text-[10px] uppercase tracking-[0.2em] font-semibold text-slate-400">{label}</p>
      <p className={`font-serif text-2xl sm:text-3xl font-semibold mt-1 break-words ${tones[tone]}`}>{value}</p>
      {hint && <p className="text-[11px] text-slate-500 mt-0.5">{hint}</p>}
    </div>
  );
};

export const Btn = ({ children, variant = 'primary', className = '', ...props }) => {
  const v = {
    primary: 'bg-brand-600 hover:bg-brand-700 text-slate-950',
    ghost: 'bg-slate-700/70 hover:bg-slate-700 text-slate-100',
    danger: 'bg-rose-600 hover:bg-rose-700 text-white',
    good: 'bg-emerald-600 hover:bg-emerald-700 text-white'
  }[variant];
  return (
    <button {...props} className={`px-4 py-2 rounded-full text-xs font-bold tracking-wide transition-all active:scale-95 disabled:opacity-50 ${v} ${className}`}>
      {children}
    </button>
  );
};

export const Badge = ({ children, tone = 'slate' }) => {
  const t = {
    slate: 'bg-slate-700 text-slate-200', green: 'bg-emerald-500/15 text-emerald-300', amber: 'bg-amber-500/15 text-amber-300',
    red: 'bg-rose-500/15 text-rose-300', blue: 'bg-sky-500/15 text-sky-300'
  }[tone];
  return <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${t}`}>{children}</span>;
};

export const inputCls = 'w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20';

export const Field = ({ label, children }) => (
  <label className="block text-xs">
    <span className="block text-slate-400 font-bold mb-1">{label}</span>
    {children}
  </label>
);

export const Modal = ({ title, onClose, children, wide }) => (
  <div className="modal-overlay fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
    <div className={`modal-box bg-slate-900 border border-gold-500/20 rounded-t-3xl sm:rounded-3xl w-full ${wide ? 'sm:max-w-3xl' : 'sm:max-w-md'} max-h-[92dvh] sm:max-h-[90vh] overflow-y-auto p-5 sm:p-6 text-white shadow-soft`} onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-serif text-lg font-semibold text-cream-50">{title}</h3>
        <button onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-gold-400 text-2xl leading-none px-1">×</button>
      </div>
      {children}
    </div>
  </div>
);

export const Tabs = ({ tabs, value, onChange }) => (
  <div className="flex gap-1.5 mb-5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible [&>button]:shrink-0 [&>button]:whitespace-nowrap">
    {tabs.map(([k, label]) => (
      <button key={k} onClick={() => onChange(k)}
        className={`px-4 py-2 rounded-full text-xs font-bold transition-colors ${value === k ? 'bg-brand-600 text-slate-950' : 'bg-slate-800 text-slate-400 hover:text-gold-300'}`}>
        {label}
      </button>
    ))}
  </div>
);

export const PageHeader = ({ title, subtitle, children }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
    <div className="min-w-0">
      <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-cream-50">{title}</h1>
      <div className="ornament mt-2 !justify-start [&::after]:hidden"><Sparkle className="h-3 w-3 fill-current" /></div>
      {subtitle && <p className="text-xs text-slate-400 mt-1.5">{subtitle}</p>}
    </div>
    <div className="flex flex-wrap items-center gap-2">{children}</div>
  </div>
);

export const Empty = ({ children }) => <p className="text-xs text-slate-500 text-center py-8">{children}</p>;

export const Table = ({ head, children }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-xs text-left">
      <thead>
        <tr className="text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-700/70">
          {head.map((h) => <th key={h} className="py-2 pr-4 font-bold whitespace-nowrap">{h}</th>)}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-800">{children}</tbody>
    </table>
  </div>
);

export const Stars = ({ value = 0, size = 'text-sm' }) => (
  <span className={`${size} inline-flex items-center`} aria-label={`${value} out of 5`}>
    {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`h-[1em] w-[1em] fill-current ${n <= Math.round(value) ? 'text-amber-400' : 'text-slate-600'}`} />)}
  </span>
);

export const money = (n) => `Rs. ${Number(n || 0).toLocaleString('en-US')}`;
export const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '-');
