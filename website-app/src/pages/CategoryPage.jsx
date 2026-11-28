import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { api, assetUrl, FALLBACK_IMG } from '../lib/apiBase';
import { DishCard } from '../components/DishCard';

/** /category            -> all categories
 *  /category/:id        -> dishes in one category */
export const CategoryPage = () => {
  const { id } = useParams();
  const [cats, setCats] = useState([]);
  const [items, setItems] = useState(null);

  useEffect(() => {
    api('/menu/categories').then((d) => setCats(d.categories || [])).catch(() => {});
  }, []);
  useEffect(() => {
    setItems(null);
    if (id) api(`/menu/items?categoryId=${id}`).then((d) => setItems(d.items)).catch(() => setItems([]));
  }, [id]);

  const current = cats.find((c) => c._id === id);
  useEffect(() => { document.title = current ? `${current.name} · Menu` : 'Menu categories'; }, [current]);

  if (!id) {
    return (
      <div className="container-x pb-24 pt-32">
        <h1 className="font-serif text-4xl">Menu categories</h1>
        <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">
          {cats.map((c) => (
            <Link key={c._id} to={`/category/${c._id}`} className="group relative aspect-[4/5] overflow-hidden rounded-3xl bg-ink-900">
              <img src={assetUrl(c.image) || FALLBACK_IMG} alt="" loading="lazy" onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} className="h-full w-full object-cover opacity-80 transition duration-700 group-hover:scale-110" />
              <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-transparent to-transparent" />
              <p className="absolute inset-x-0 bottom-5 text-center font-serif text-xl text-cream-50">{c.name}</p>
            </Link>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="container-x pb-24 pt-32">
      <Link to="/category" className="text-sm text-ink-600 hover:text-ink-900"><ArrowLeft className="mr-1 inline h-4 w-4 -mt-0.5" />All categories</Link>
      <h1 className="mt-2 font-serif text-4xl">{current?.name || 'Category'}</h1>
      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items === null && [1, 2, 3].map((n) => <div key={n} className="h-80 animate-pulse rounded-3xl bg-cream-200" />)}
        {items?.map((i) => <DishCard key={i._id} item={i} />)}
      </div>
      {items && items.length === 0 && <p className="py-16 text-center text-ink-600">No dishes in this category yet.</p>}
    </div>
  );
};
