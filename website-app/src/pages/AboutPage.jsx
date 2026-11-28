import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Flame, Leaf, HeartHandshake } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';

export const AboutPage = () => {
  const { settings: s } = useSettings();
  useEffect(() => { document.title = `Our story · ${s?.name || 'GourmetHub'}`; }, [s?.name]);
  return (
    <div>
      <header className="relative flex h-[60vh] min-h-[420px] items-center justify-center overflow-hidden bg-ink-950 text-center">
        <img src="https://images.unsplash.com/photo-1600891964092-4316c288032e?auto=format&fit=crop&w=1800&q=70" alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover opacity-40" />
        <div className="relative px-4"><p className="eyebrow mb-4 !text-gold-400">Our story</p><h1 className="font-serif text-5xl font-semibold text-cream-50 sm:text-6xl">{s?.aboutTitle || 'A table that tells a story'}</h1></div>
      </header>
      <section className="container-x py-20"><p className="mx-auto max-w-3xl text-center font-serif text-2xl leading-relaxed text-ink-900/85">{s?.aboutText}</p></section>
      <section className="bg-cream-100 py-20"><div className="container-x grid gap-8 md:grid-cols-3">
        {[[Leaf, 'Honest ingredients', 'We buy from trusted suppliers and cook with what is fresh, never with shortcuts.'], [Flame, 'Patient cooking', 'Slow stocks, hand-made sauces and grills fired to order - flavour takes time.'], [HeartHandshake, 'Warm hospitality', 'Whether you dine in or order home, we treat every guest like family.']].map(([Icon, t, d]) => (
          <div key={t} className="rounded-3xl bg-white p-8 text-center shadow-soft"><span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-ink-900 text-gold-400"><Icon className="h-6 w-6" /></span><h3 className="font-serif text-xl">{t}</h3><p className="mt-2 text-sm text-ink-600">{d}</p></div>
        ))}</div></section>
      <section className="container-x py-20 text-center"><h2 className="font-serif text-3xl">Hungry already?</h2><div className="mt-6 flex justify-center gap-3"><Link to="/menu" className="btn-gold">Order online</Link><Link to="/contact" className="btn-outline">Book a table</Link></div></section>
    </div>
  );
};
