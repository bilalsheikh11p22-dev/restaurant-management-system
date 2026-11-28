import React from 'react';
import { Star } from 'lucide-react';

export const Stars = ({ value = 0, size = 'text-base', className = '' }) => (
  <span className={`inline-flex items-center ${size} ${className}`} role="img" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Star key={n} className={`h-[1em] w-[1em] fill-current ${n <= Math.round(value) ? 'text-gold-500' : 'text-ink-900/15'}`} />
    ))}
  </span>
);

export const StarInput = ({ value, onChange, label }) => (
  <div className="inline-flex gap-1" role="radiogroup" aria-label={label}>
    {[1, 2, 3, 4, 5].map((n) => (
      <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
        onClick={() => onChange(n)} className={`p-0.5 transition-transform hover:scale-110 ${n <= value ? 'text-gold-500' : 'text-ink-900/20'}`}>
        <Star className="h-8 w-8 fill-current" />
      </button>
    ))}
  </div>
);
