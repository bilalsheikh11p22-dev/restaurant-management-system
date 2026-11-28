import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, Flame, Leaf, Minus, Plus } from 'lucide-react';
import { api, assetUrl, FALLBACK_IMG } from '../lib/apiBase';
import { useCart } from '../context/CartContext';
import { useSettings } from '../context/SettingsContext';
import { ReviewList } from '../components/ReviewList';
import { Stars } from '../components/Stars';
import { money } from '../lib/format';

export const DishPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const { ratings, settings } = useSettings();
  const [item, setItem] = useState(null);
  const [error, setError] = useState('');
  const [variant, setVariant] = useState(null);
  const [mods, setMods] = useState([]);
  const [notes, setNotes] = useState('');
  const [qty, setQty] = useState(1);

  useEffect(() => {
    api(`/menu/items/${id}`).then((d) => { setItem(d.item); setVariant(d.item.variants?.[0] || null); document.title = `${d.item.name} · ${settings?.name || 'GourmetHub'}`; })
      .catch(() => setError('We could not find that dish.'));
  }, [id, settings?.name]);

  if (error) return <div className="container-x py-40 text-center"><p className="font-serif text-2xl">{error}</p><Link to="/menu" className="btn-dark mt-6">Back to the menu</Link></div>;
  if (!item) return <div className="container-x pt-32"><div className="h-96 animate-pulse rounded-3xl bg-cream-200" /></div>;

  const sym = settings?.currencySymbol || 'Rs.';
  const unit = (variant ? variant.price : item.basePrice) + mods.reduce((s, m) => s + m.price, 0);
  const r = ratings?.items?.[item._id];
  const toggleMod = (m) => setMods((p) => (p.some((x) => x.name === m.name) ? p.filter((x) => x.name !== m.name) : [...p, m]));

  const add = (go) => { const ok = addToCart(item, variant, mods, notes.trim(), qty); if (ok && go) navigate('/cart'); };

  return (
    <div className="pt-28">
      <div className="container-x pb-20">
        <button onClick={() => navigate(-1)} className="mb-6 flex items-center gap-2 text-sm text-ink-600 hover:text-ink-900"><ArrowLeft className="h-4 w-4" />Back</button>
        <div className="grid gap-10 lg:grid-cols-2">
          <img src={assetUrl(item.image) || FALLBACK_IMG} alt={item.name} onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} className="aspect-square w-full rounded-[2rem] object-cover shadow-soft" />
          <div>
            <p className="eyebrow mb-2">{item.categoryId?.name}</p>
            <h1 className="font-serif text-4xl font-semibold leading-tight sm:text-5xl">{item.name}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-ink-600">
              {r && <span className="flex items-center gap-2"><Stars value={r.average} />{r.average} ({r.count} reviews)</span>}
              <span className="flex items-center gap-1"><Clock className="h-4 w-4" />{item.prepTimeMinutes} min prep</span>
              {item.isVegetarian && <span className="flex items-center gap-1 text-emerald-700"><Leaf className="h-4 w-4" />Vegetarian</span>}
              {item.spiceLevel > 0 && <span className="flex items-center gap-1 text-wine-500"><Flame className="h-4 w-4" />Spice {item.spiceLevel}/3</span>}
              {item.calories && <span>{item.calories} kcal</span>}
            </div>
            <p className="mt-5 text-lg leading-relaxed text-ink-600">{item.description}</p>
            {item.allergenInfo?.length > 0 && <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900"><strong>Allergens:</strong> {item.allergenInfo.join(', ')}</p>}

            {item.variants?.length > 0 && (
              <fieldset className="mt-7"><legend className="mb-3 text-sm font-semibold uppercase tracking-wider">Choose a size</legend>
                <div className="flex flex-wrap gap-2">{item.variants.map((v) => <button type="button" key={v.name} onClick={() => setVariant(v)} className={`rounded-full px-5 py-2.5 text-sm font-semibold ${variant?.name === v.name ? 'bg-ink-900 text-gold-400' : 'bg-white ring-1 ring-ink-900/15 hover:ring-gold-500'}`}>{v.name} · {money(v.price, sym)}</button>)}</div></fieldset>
            )}
            {item.modifiers?.length > 0 && (
              <fieldset className="mt-6"><legend className="mb-3 text-sm font-semibold uppercase tracking-wider">Make it yours</legend>
                <div className="space-y-2">{item.modifiers.map((m) => <label key={m.name} className="flex cursor-pointer items-center justify-between rounded-xl bg-white px-4 py-3 text-sm ring-1 ring-ink-900/10"><span className="flex items-center gap-3"><input type="checkbox" className="accent-amber-600" checked={mods.some((x) => x.name === m.name)} onChange={() => toggleMod(m)} />{m.name}</span><span className="text-ink-600">+ {money(m.price, sym)}</span></label>)}</div></fieldset>
            )}
            <label className="mt-6 block text-sm font-semibold uppercase tracking-wider">Special instructions<textarea className="field mt-2 h-20 normal-case tracking-normal" maxLength={200} placeholder="Allergies, how you'd like it cooked…" value={notes} onChange={(e) => setNotes(e.target.value)} /></label>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <div className="flex items-center rounded-full bg-white ring-1 ring-ink-900/15">
                <button aria-label="Decrease quantity" className="flex h-12 w-12 items-center justify-center" onClick={() => setQty(Math.max(1, qty - 1))}><Minus className="h-4 w-4" /></button>
                <span className="w-8 text-center font-semibold" aria-live="polite">{qty}</span>
                <button aria-label="Increase quantity" className="flex h-12 w-12 items-center justify-center" onClick={() => setQty(Math.min(50, qty + 1))}><Plus className="h-4 w-4" /></button>
              </div>
              {item.isAvailable === false ? <p className="flex-1 rounded-full bg-ink-900/10 py-4 text-center text-sm font-semibold text-ink-600">Sold out today</p> : <>
              <button className="btn-gold flex-1 !py-4" onClick={() => add(false)}>Add to order · {money(unit * qty, sym)}</button>
              <button className="btn-dark !py-4" onClick={() => add(true)}>Order now</button></>}
            </div>
          </div>
        </div>

        <section className="mx-auto mt-20 max-w-4xl">
          <h2 className="mb-6 font-serif text-3xl">Guest reviews</h2>
          <ReviewList menuItemId={item._id} />
          <p className="mt-6 text-center text-xs text-ink-600">Only guests who have received this dish can review it. After your order arrives, rate it from the order tracking page.</p>
        </section>
      </div>
    </div>
  );
};
