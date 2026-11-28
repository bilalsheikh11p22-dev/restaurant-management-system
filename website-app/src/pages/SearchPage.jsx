import React, { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api } from '../lib/apiBase';
import { DishCard } from '../components/DishCard';

export const SearchPage = () => {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const [text, setText] = useState(q);
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { document.title = q ? `“${q}” · Search` : 'Search the menu'; }, [q]);
  useEffect(() => {
    if (!q.trim()) { setItems([]); return undefined; }
    setItems(null);
    const t = setTimeout(() => api(`/menu/items?search=${encodeURIComponent(q.trim())}`).then((d) => { setItems(d.items); setError(''); }).catch((e) => setError(e.message)), 150);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="container-x pb-24 pt-32">
      <h1 className="font-serif text-4xl">Search the menu</h1>
      <form className="relative mt-6 max-w-2xl" onSubmit={(e) => { e.preventDefault(); setParams(text.trim() ? { q: text.trim() } : {}); }} role="search">
        <Search className="absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-600/60" />
        <input autoFocus className="field !rounded-full !py-4 pl-14" placeholder="Search by dish or ingredient…" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search dishes" />
      </form>
      {error && <p className="mt-6 text-sm text-rose-600">{error}</p>}
      {q && items && <p className="mt-6 text-sm text-ink-600">{items.length} result{items.length === 1 ? '' : 's'} for “{q}”</p>}
      {items === null && <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3].map((n) => <div key={n} className="h-80 animate-pulse rounded-3xl bg-cream-200" />)}</div>}
      {items && items.length === 0 && q && <div className="py-16 text-center"><p className="font-serif text-2xl">Nothing matched “{q}”</p><p className="mt-2 text-ink-600">Check the spelling or browse our full menu.</p><Link to="/menu" className="btn-dark mt-6">View menu</Link></div>}
      {items && items.length > 0 && <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{items.map((i) => <DishCard key={i._id} item={i} />)}</div>}
    </div>
  );
};
