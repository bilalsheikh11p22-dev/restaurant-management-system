import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Banknote, CreditCard, Lock, ArrowLeft } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useSettings } from '../context/SettingsContext';
import { api } from '../lib/apiBase';
import { useCustomer } from '../context/CustomerContext';
import { money, rememberOrder } from '../lib/format';

const PHONE_RE = /^[+\d][\d\s\-()]{6,19}$/;

export const CheckoutPage = () => {
  const { cartItems, clearCart } = useCart();
  const { settings } = useSettings();
  const navigate = useNavigate();
  const { customer } = useCustomer();
  const sym = settings?.currencySymbol || 'Rs.';
  const zones = (settings?.zones || []).filter((z) => z.isActive !== false);
  const [f, setF] = useState(() => { try { return JSON.parse(localStorage.getItem('rms_checkout') || '{}'); } catch { return {}; } });
  useEffect(() => { if (customer) setF((p) => ({ customerName: customer.name, customerPhone: customer.phone, deliveryAddress: customer.address, deliveryArea: customer.area || undefined, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v)) })); }, [customer]); // prefill from the account without overwriting typed values
  const [payment, setPayment] = useState('cod');
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});

  useEffect(() => { if (!customer) navigate('/login', { replace: true, state: { from: '/checkout', reason: 'checkout' } }); }, [customer, navigate]);
  useEffect(() => { document.title = 'Checkout'; if (!cartItems.length) navigate('/menu', { replace: true }); }, [cartItems.length, navigate]);
  useEffect(() => { if (!f.deliveryArea && zones[0]) setF((p) => ({ ...p, deliveryArea: zones[0].name })); }, [zones.length]); // eslint-disable-line

  const lines = cartItems.map((c) => ({ menuItemId: c.menuItemId, qty: c.qty, variantName: c.variantName, selectedModifiers: c.selectedModifiers, notes: c.notes }));
  useEffect(() => {
    if (!cartItems.length || !f.deliveryArea) return undefined;
    const t = setTimeout(() => api('/public/website/quote', { method: 'POST', body: { items: lines, deliveryArea: f.deliveryArea } }).then((d) => { setQuote(d.quote); setError(''); }).catch((e) => setError(e.message)), 200);
    return () => clearTimeout(t);
  }, [cartItems, f.deliveryArea]); // eslint-disable-line

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const validate = () => {
    const er = {};
    if (!f.customerName?.trim()) er.customerName = 'Please tell us your name';
    if (!PHONE_RE.test((f.customerPhone || '').trim())) er.customerPhone = 'Enter a valid phone number';
    if (!f.deliveryAddress?.trim() || f.deliveryAddress.trim().length < 8) er.deliveryAddress = 'Enter your full delivery address';
    if (!f.deliveryArea) er.deliveryArea = 'Choose a delivery area';
    setErrors(er);
    return !Object.keys(er).length;
  };

  const place = async (e) => {
    e.preventDefault();
    if (!customer) { navigate('/login', { state: { from: '/checkout', reason: 'checkout' } }); return; }
    if (!validate()) return;
    setBusy(true); setError('');
    try {
      localStorage.setItem('rms_checkout', JSON.stringify({ customerName: f.customerName, customerPhone: f.customerPhone, deliveryAddress: f.deliveryAddress, deliveryArea: f.deliveryArea }));
      const d = await api('/public/website/orders', { method: 'POST', body: { ...f, paymentMethod: payment, items: lines } });
      rememberOrder({ token: d.secureTrackingToken, orderNumber: d.orderNumber, total: d.order.total });
      clearCart();
      navigate(payment === 'digital' ? `/payment-result/${d.secureTrackingToken}` : `/order-confirmation/${d.secureTrackingToken}`, { replace: true, state: { order: d.order } });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const err = (k) => errors[k] && <p className="mt-1 text-xs text-rose-600" role="alert">{errors[k]}</p>;
  const closed = quote && !quote.orderingOpen;

  return (
    <div className="container-x pb-20 pt-32">
      <h1 className="mb-8 font-serif text-4xl">Checkout</h1>
      <form onSubmit={place} noValidate className="grid gap-8 lg:grid-cols-[1fr_400px]">
        <div className="space-y-8">
          <section className="rounded-3xl bg-white p-7 ring-1 ring-ink-900/5">
            <h2 className="mb-5 font-serif text-2xl">Delivery details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium">Full name<input className="field mt-1.5" autoComplete="name" value={f.customerName || ''} onChange={set('customerName')} />{err('customerName')}</label>
              <label className="text-sm font-medium">Phone number<input className="field mt-1.5" type="tel" autoComplete="tel" value={f.customerPhone || ''} onChange={set('customerPhone')} placeholder="+92 3xx xxxxxxx" />{err('customerPhone')}</label>
              <label className="text-sm font-medium sm:col-span-2">Delivery area<select className="field mt-1.5" value={f.deliveryArea || ''} onChange={set('deliveryArea')}>{zones.map((z) => <option key={z.name} value={z.name}>{z.name} - {sym} {z.fee} · ~{z.estimatedMinutes} min</option>)}</select>{err('deliveryArea')}</label>
              <label className="text-sm font-medium sm:col-span-2">Full address<textarea className="field mt-1.5 h-24" autoComplete="street-address" value={f.deliveryAddress || ''} onChange={set('deliveryAddress')} placeholder="House / flat, street, landmark" />{err('deliveryAddress')}</label>
              <label className="text-sm font-medium sm:col-span-2">Note for the rider (optional)<input className="field mt-1.5" maxLength={300} value={f.deliveryInstructions || ''} onChange={set('deliveryInstructions')} placeholder="Gate code, call on arrival…" /></label>
            </div>
          </section>

          <section className="rounded-3xl bg-white p-7 ring-1 ring-ink-900/5">
            <h2 className="mb-5 font-serif text-2xl">Payment</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <button type="button" onClick={() => setPayment('cod')} aria-pressed={payment === 'cod'} className={`flex items-center gap-4 rounded-2xl p-5 text-left ring-2 transition ${payment === 'cod' ? 'bg-cream-100 ring-gold-500' : 'ring-ink-900/10'}`}><Banknote className="h-6 w-6 text-gold-600" /><span><span className="block font-semibold">Cash on delivery</span><span className="text-xs text-ink-600">Pay the rider when your food arrives</span></span></button>
              {settings?.onlinePaymentEnabled !== false && <button type="button" onClick={() => setPayment('digital')} aria-pressed={payment === 'digital'} className={`flex items-center gap-4 rounded-2xl p-5 text-left ring-2 transition ${payment === 'digital' ? 'bg-cream-100 ring-gold-500' : 'ring-ink-900/10'}`}><CreditCard className="h-6 w-6 text-gold-600" /><span><span className="block font-semibold">Pay online</span><span className="text-xs text-ink-600">Card / wallet (demo gateway)</span></span></button>}
            </div>
          </section>
        </div>

        <aside className="h-fit rounded-3xl bg-ink-900 p-7 text-cream-100 lg:sticky lg:top-28">
          <h2 className="font-serif text-2xl text-cream-50">Order summary</h2>
          <ul className="mt-4 max-h-56 space-y-2 overflow-y-auto text-sm">{cartItems.map((c, i) => <li key={i} className="flex justify-between gap-3"><span>{c.qty} × {c.name}{c.variantName ? ` (${c.variantName})` : ''}</span><span>{money(c.itemTotal, sym)}</span></li>)}</ul>
          <dl className="mt-5 space-y-2 border-t border-cream-50/15 pt-4 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(quote?.subtotal, sym)}</dd></div>
            <div className="flex justify-between"><dt>Tax</dt><dd>{money(quote?.tax, sym)}</dd></div>
            <div className="flex justify-between"><dt>Delivery</dt><dd>{money(quote?.deliveryFee, sym)}</dd></div>
            <div className="flex justify-between border-t border-cream-50/15 pt-3 text-lg font-semibold text-gold-400"><dt>Total</dt><dd>{money(quote?.total, sym)}</dd></div>
          </dl>
          {quote?.estimatedMinutes && <p className="mt-3 text-xs text-cream-100/60">Estimated delivery: ~{quote.estimatedMinutes} minutes</p>}
          {quote && !quote.minOrderMet && <p className="mt-4 rounded-xl bg-amber-500/15 p-3 text-xs text-amber-200">Minimum order for this area is {money(quote.minOrderAmount, sym)}.</p>}
          {closed && <p className="mt-4 rounded-xl bg-rose-500/15 p-3 text-xs text-rose-200">We're closed for online orders right now (open {quote.openingTime} - {quote.closingTime}).</p>}
          {error && <p className="mt-4 rounded-xl bg-rose-500/15 p-3 text-xs text-rose-200" role="alert">{error}</p>}
          <button className="btn-gold mt-6 w-full !py-4" disabled={busy || closed || (quote && !quote.minOrderMet)}>{busy ? 'Placing your order…' : <><Lock className="h-4 w-4" />Place order · {money(quote?.total, sym)}</>}</button>
          <p className="mt-3 text-center text-[11px] text-cream-100/50">Final prices are confirmed by our server when you place the order.</p>
          <Link to="/cart" className="mt-2 block text-center text-sm text-cream-100/70 hover:text-gold-400"><ArrowLeft className="mr-1 inline h-4 w-4 -mt-0.5" />Edit order</Link>
        </aside>
      </form>
    </div>
  );
};
