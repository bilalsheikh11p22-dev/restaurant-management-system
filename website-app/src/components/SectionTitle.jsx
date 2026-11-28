import React from 'react';

export const SectionTitle = ({ eyebrow, title, subtitle, light = false }) => (
  <div className="mx-auto mb-12 max-w-2xl text-center">
    {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
    <h2 className={`font-serif text-3xl font-semibold sm:text-4xl ${light ? 'text-cream-50' : 'text-ink-900'}`}>{title}</h2>
    <div className="ornament mt-4"><span className="text-xs">✦</span></div>
    {subtitle && <p className={`mt-4 text-base leading-relaxed ${light ? 'text-cream-100/70' : 'text-ink-600'}`}>{subtitle}</p>}
  </div>
);
