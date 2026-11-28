import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import { api } from '../lib/apiBase';
import { useSettings } from '../context/SettingsContext';
import { DishCard } from '../components/DishCard';

export const MenuPage = () => {
  const [params, setParams] = useSearchParams();
  const { ratings } = useSettings();
  const [items, setItems] = useState([]);
  const [cats, setCats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState(params.get('q') || '');
  const [sort, setSort] = useState('recommended');
  const [maxPrice, setMaxPrice] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const searchRef = useRef(null);
  const category = params.get('category') || 'all';

  useEffect(() => {
    document.title = 'Menu · GourmetHub';
    Promise.all([api('/menu/items'), api('/menu/categories')])
      .then(([i, c]) => { setItems(i.items || []); setCats(c.categories || []); })
      .catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, []);
  useEffect(() => { if (params.get('focus') === 'search') searchRef.current?.focus(); }, [params]);

  const setCategory = (id) => { const p = new URLSearchParams(params); if (id === 'all') p.delete('category'); else p.set('category', id); setParams(p, { replace: true }); };

  const shown = useMemo(() => {
    let list = items.filter((i) => category === 'all' || (i.categoryId?._id || i.categoryId) === category);
    const term = q.trim().toLowerCase();
    if (term) list = list.filter((i) => `${i.name} ${i.description || ''}`.toLowerCase().includes(term));
    if (maxPrice) list = list.filter((i) => i.basePrice <= Number(maxPrice));
    if (vegOnly) list = list.filter((i) => i.isVegetarian);
    const rate = (i) => ratings?.items?.[i._id]?.average || 0;
    const sorters = { 'price-asc': (a, b) => a.basePrice - b.basePrice, 'price-desc': (a, b) => b.basePrice - a.basePrice, rating: (a, b) => rate(b) - rate(a), name: (a, b) => a.name.localeCompare(b.name) };
    return sorters[sort] ? [...list].sort(sorters[sort]) : list;
  }, [items, category, q, maxPrice, vegOnly, sort, ratings]);

  return (
    <div className="pt-20">
      <header className="bg-ink-900 py-16 text-center">
        <p className="eyebrow mb-3 !text-gold-400">Our menu</p>
        <h1 className="font-serif text-4xl font-semibold text-cream-50 sm:text-5xl">Taste something extraordinary</h1>
      </header>

      <div className="sticky top-20 z-30 border-b border-ink-900/10 bg-cream-50/95 backdrop-blur">
        <div className="container-x flex gap-2 overflow-x-auto py-4" role="tablist" aria-label="Menu categories">
          {[{ _id: 'all', name: 'All dishes' }, ...cats].map((c) => (
            <button key={c._id} role="tab" aria-selected={category === c._id} onClick={() => setCategory(c._id)}
              className={`shrink-0 rounded-full px-5 py-2 text-sm font-semibold transition ${category === c._id ? 'bg-ink-900 text-gold-400' : 'bg-white text-ink-900 ring-1 ring-ink-900/10 hover:ring-gold-500'}`}>{c.name}</button>
          ))}
        </div>
      </div>

      <div className="container-x py-10">
        <div className="mb-8 grid gap-3 md:grid-cols-[1fr_auto_auto_auto]">
          <label className="relative"><span className="sr-only">Search dishes</span><Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-600/60" /><input ref={searchRef} className="field pl-11" placeholder="Search dishes, ingredients…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <select className="field md:w-44" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="recommended">Recommended</option><option value="rating">Top rated</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="name">Name A-Z</option></select>
          <label className="flex items-center gap-2"><SlidersHorizontal className="h-4 w-4 text-ink-600" /><input type="number" min="0" className="field md:w-32" placeholder="Max price" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} /></label>
          <label className="flex items-center gap-2 rounded-xl bg-white px-4 text-sm ring-1 ring-ink-900/10"><input type="checkbox" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} className="accent-emerald-600" />Vegetarian</label>
        </div>

        {loading && <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3].map((n) => <div key={n} className="h-96 animate-pulse rounded-3xl bg-cream-200" />)}</div>}
        {error && <p className="rounded-2xl bg-rose-50 p-5 text-center text-sm text-rose-700">{error}</p>}
        {!loading && !error && shown.length === 0 && (
          <div className="py-20 text-center"><p className="font-serif text-2xl">No dishes found</p><p className="mt-2 text-ink-600">Try a different search or clear your filters.</p><button className="btn-outline mt-6" onClick={() => { setQ(''); setMaxPrice(''); setVegOnly(false); setCategory('all'); }}>Clear filters</button></div>
        )}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{shown.map((i) => <DishCard key={i._id} item={i} />)}</div>
      </div>
    </div>
  );
};
