import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2, ShoppingBag } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useCustomer } from '../context/CustomerContext';
import { useSettings } from '../context/SettingsContext';
import { api, assetUrl, FALLBACK_IMG } from '../lib/apiBase';
import { money } from '../lib/format';

export const CartPage = () => {
  const { cartItems, updateQuantity, removeFromCart, cartSubtotal } = useCart();
  const { settings } = useSettings();
  const navigate = useNavigate();
  const { customer } = useCustomer();
  const sym = settings?.currencySymbol || 'Rs.';
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'Your order';
    if (!cartItems.length) { setQuote(null); return undefined; }
    const t = setTimeout(() => {
      api('/public/website/quote', { method: 'POST', body: { items: cartItems.map((c) => ({ menuItemId: c.menuItemId, qty: c.qty, variantName: c.variantName, selectedModifiers: c.selectedModifiers })) } })
        .then((d) => { setQuote(d.quote); setError(''); }).catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [cartItems]);

  if (!cartItems.length) {
    return (
      <div className="container-x py-40 text-center"><ShoppingBag className="mx-auto mb-5 h-14 w-14 text-gold-500" /><h1 className="font-serif text-3xl">Your order is empty</h1><p className="mt-2 text-ink-600">Explore our menu and add something delicious.</p><Link to="/menu" className="btn-gold mt-7">Browse the menu</Link></div>
    );
  }

  return (
    <div className="container-x pb-20 pt-32">
      <h1 className="mb-8 font-serif text-4xl">Your order</h1>
      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <ul className="space-y-4">
          {cartItems.map((c, i) => (
            <li key={`${c.menuItemId}-${i}`} className="flex gap-4 rounded-3xl bg-white p-4 ring-1 ring-ink-900/5">
              <img src={assetUrl(c.image) || FALLBACK_IMG} alt="" className="h-24 w-24 shrink-0 rounded-2xl object-cover" onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex justify-between gap-3"><p className="font-serif text-lg leading-snug">{c.name}</p><p className="font-semibold">{money(c.itemTotal, sym)}</p></div>
                <p className="text-xs text-ink-600">{[c.variantName, ...(c.selectedModifiers || []).map((m) => m.name)].filter(Boolean).join(' · ')}</p>
                {c.notes && <p className="text-xs italic text-ink-600">“{c.notes}”</p>}
                <div className="mt-auto flex items-center justify-between pt-2">
                  <div className="flex items-center rounded-full ring-1 ring-ink-900/15"><button aria-label="Decrease" className="h-9 w-9" onClick={() => updateQuantity(i, -1)}><Minus className="mx-auto h-3.5 w-3.5" /></button><span className="w-7 text-center text-sm font-semibold">{c.qty}</span><button aria-label="Increase" className="h-9 w-9" onClick={() => updateQuantity(i, 1)}><Plus className="mx-auto h-3.5 w-3.5" /></button></div>
                  <button aria-label={`Remove ${c.name}`} onClick={() => removeFromCart(i)} className="text-ink-600 hover:text-wine-600"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <aside className="h-fit rounded-3xl bg-ink-900 p-7 text-cream-100 lg:sticky lg:top-28">
          <h2 className="font-serif text-2xl text-cream-50">Summary</h2>
          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(quote?.subtotal ?? cartSubtotal, sym)}</dd></div>
            {quote && <div className="flex justify-between"><dt>Tax</dt><dd>{money(quote.tax, sym)}</dd></div>}
            <div className="flex justify-between text-cream-100/60"><dt>Delivery fee</dt><dd>Calculated at checkout</dd></div>
          </dl>
          {quote && !quote.minOrderMet && <p className="mt-4 rounded-xl bg-amber-500/15 p-3 text-xs text-amber-200">Minimum order is {money(quote.minOrderAmount, sym)}. Add {money(quote.minOrderAmount - quote.subtotal, sym)} more.</p>}
          {quote && !quote.orderingOpen && <p className="mt-4 rounded-xl bg-rose-500/15 p-3 text-xs text-rose-200">We're not taking online orders right now (open {quote.openingTime} - {quote.closingTime}).</p>}
          {error && <p className="mt-4 rounded-xl bg-rose-500/15 p-3 text-xs text-rose-200">{error}</p>}
          <button className="btn-gold mt-6 w-full !py-4" disabled={!!error || (quote && !quote.orderingOpen)} onClick={() => (customer ? navigate('/checkout') : navigate('/login', { state: { from: '/checkout', reason: 'checkout' } }))}>{customer ? 'Proceed to checkout' : 'Sign in to checkout'}</button>
          <Link to="/menu" className="mt-3 block text-center text-sm text-cream-100/70 hover:text-gold-400">Continue browsing</Link>
        </aside>
      </div>
    </div>
  );
};
