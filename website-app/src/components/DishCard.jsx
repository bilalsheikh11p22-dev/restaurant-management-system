import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Clock, Flame, Leaf } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useSettings } from '../context/SettingsContext';
import { Stars } from './Stars';
import { money } from '../lib/format';
import { assetUrl, FALLBACK_IMG } from '../lib/apiBase';

export const DishCard = ({ item }) => {
  const { addToCart } = useCart();
  const { ratings, settings } = useSettings();
  const navigate = useNavigate();
  const r = ratings?.items?.[item._id];
  const needsChoice = item.variants?.length > 0 || item.modifiers?.length > 0;
  const sym = settings?.currencySymbol || 'Rs.';
  const from = item.variants?.length ? Math.min(...item.variants.map((v) => v.price)) : item.basePrice;

  const quickAdd = (e) => {
    e.preventDefault();
    if (item.isAvailable === false) return;
    if (needsChoice) navigate(`/menu/${item._id}`);
    else addToCart(item);
  };

  return (
    <Link to={`/menu/${item._id}`} className="group flex flex-col overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-ink-900/5 transition hover:-translate-y-1">
      <div className="relative aspect-[4/3] overflow-hidden bg-cream-200">
        <img src={assetUrl(item.image) || FALLBACK_IMG} alt={item.name} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} />
        <div className="absolute left-3 top-3 flex gap-1.5">
          {item.isFeatured && <span className="rounded-full bg-gold-500 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-ink-950">Chef's pick</span>}
          {item.isVegetarian && <span className="flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-[10px] font-bold uppercase text-white"><Leaf className="h-3 w-3" />Veg</span>}
        </div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-serif text-lg font-semibold leading-snug text-ink-900">{item.name}</h3>
          <p className="shrink-0 font-semibold text-wine-600">{item.variants?.length ? 'from ' : ''}{money(from, sym)}</p>
        </div>
        <p className="mt-1.5 line-clamp-2 text-sm text-ink-600">{item.description}</p>
        <div className="mt-3 flex items-center gap-3 text-xs text-ink-600">
          {r ? <span className="flex items-center gap-1.5"><Stars value={r.average} size="text-sm" /><span>{r.average} ({r.count})</span></span> : <span className="text-ink-600/60">New dish</span>}
          {item.prepTimeMinutes && <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{item.prepTimeMinutes} min</span>}
          {item.spiceLevel > 0 && <span className="flex items-center gap-0.5 text-wine-500"><Flame className="h-3.5 w-3.5" />{item.spiceLevel}</span>}
        </div>
        <div className="mt-auto pt-4">
          <button onClick={quickAdd} disabled={item.isAvailable === false} className="flex w-full disabled:cursor-not-allowed disabled:bg-ink-900/30 disabled:text-cream-50 items-center justify-center gap-2 rounded-full bg-ink-900 py-2.5 text-sm font-semibold text-cream-50 transition group-hover:bg-gold-500 group-hover:text-ink-950">
            {item.isAvailable === false ? 'Sold out today' : <><Plus className="h-4 w-4" />{needsChoice ? 'Customise & add' : 'Add to order'}</>}
          </button>
        </div>
      </div>
    </Link>
  );
};
