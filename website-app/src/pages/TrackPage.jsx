import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { CheckCircle2, ChefHat, Package, Truck, Home, Phone, XCircle, ArrowRight } from 'lucide-react';
import { api, API_URL } from '../lib/apiBase';
import { useSettings } from '../context/SettingsContext';
import { ReviewForm } from '../components/ReviewForm';
import { Stars, StarInput } from '../components/Stars';
import { money } from '../lib/format';

const STEPS = [
  { key: 'received', label: 'Order received', icon: CheckCircle2 },
  { key: 'preparing', label: 'Being prepared', icon: ChefHat },
  { key: 'ready', label: 'Ready & packed', icon: Package },
  { key: 'out', label: 'On the way', icon: Truck },
  { key: 'delivered', label: 'Delivered', icon: Home }
];
const stepIndex = (o) => {
  if (o.orderStatus === 'delivered' || o.orderStatus === 'completed' || o.deliveryStatus === 'delivered') return 4;
  if (o.deliveryStatus === 'out_for_delivery' || o.orderStatus === 'out_for_delivery') return 3;
  if (o.orderStatus === 'ready' || o.deliveryStatus === 'picked_up') return 2;
  if (o.orderStatus === 'preparing') return 1;
  return 0;
};

export const TrackPage = () => {
  const { token } = useParams();
  const { settings } = useSettings();
  const sym = settings?.currencySymbol || 'Rs.';
  const [o, setO] = useState(null);
  const [error, setError] = useState('');
  const [eligible, setEligible] = useState(null);
  const [reviewing, setReviewing] = useState(null);
  const [fb, setFb] = useState({ overall: 0, food: 0, delivery: 0, packaging: 0, comment: '' });
  const [fbDone, setFbDone] = useState(false);

  const load = useCallback(() => api(`/public/orders/track/${token}`).then((d) => { setO(d.order); setError(''); }).catch((e) => setError(e.message)), [token]);
  const loadEligible = useCallback(() => api(`/public/reviews/eligible?trackingToken=${token}`).then(setEligible).catch(() => {}), [token]);

  useEffect(() => { document.title = 'Track your order'; load(); }, [load]);
  useEffect(() => {
    const socket = io(API_URL || window.location.origin, {
      reconnectionAttempts: 3, transports: ['websocket', 'polling'] });
    socket.on('connect', () => socket.emit('join', { orderToken: token }));
    ['order:updated', 'delivery:status-updated'].forEach((ev) => socket.on(ev, load));
    const poll = setInterval(load, 30000); // safety net if the socket drops
    return () => { socket.disconnect(); clearInterval(poll); };
  }, [token, load]);
  useEffect(() => { if (o && ['delivered', 'completed'].includes(o.orderStatus)) loadEligible(); }, [o?.orderStatus]); // eslint-disable-line

  if (error) return <div className="container-x py-40 text-center"><XCircle className="mx-auto mb-4 h-12 w-12 text-wine-500" /><p className="font-serif text-2xl">{error}</p><Link to="/my-orders" className="btn-dark mt-6">My orders</Link></div>;
  if (!o) return <div className="container-x pt-36"><div className="h-80 animate-pulse rounded-3xl bg-cream-200" /></div>;

  const cancelled = o.orderStatus === 'cancelled';
  const failed = ['failed', 'returned'].includes(o.deliveryStatus);
  const idx = stepIndex(o);
  const delivered = idx === 4;

  const sendFeedback = async (e) => {
    e.preventDefault();
    try {
      await api('/public/feedback', { method: 'POST', body: { trackingToken: token, comment: fb.comment, ratings: { overall: fb.overall, food: fb.food || undefined, delivery: fb.delivery || undefined, packaging: fb.packaging || undefined } } });
      setFbDone(true);
    } catch (err) { alert(err.message); }
  };

  return (
    <div className="container-x pb-24 pt-32">
      <div className="mx-auto max-w-3xl">
        <p className="eyebrow mb-2">Order {o.orderNumber}</p>
        <h1 className="font-serif text-4xl">{cancelled ? 'Order cancelled' : failed ? 'Delivery could not be completed' : delivered ? 'Enjoy your meal!' : 'Your order is in progress'}</h1>

        {!cancelled && !failed && (
          <ol className="mt-10 grid grid-cols-5 gap-0.5 text-[10px] sm:gap-1 sm:text-xs" aria-label="Order progress">
            {STEPS.map((s, i) => { const Icon = s.icon; const done = i <= idx; return (
              <li key={s.key} className="flex flex-col items-center text-center" aria-current={i === idx ? 'step' : undefined}>
                <span className={`flex h-12 w-12 items-center justify-center rounded-full transition ${done ? 'bg-gold-500 text-ink-950' : 'bg-ink-900/10 text-ink-600'} ${i === idx && !delivered ? 'ring-4 ring-gold-500/30' : ''}`}><Icon className="h-5 w-5" /></span>
                <span className={`mt-2 text-[11px] font-medium leading-tight ${done ? 'text-ink-900' : 'text-ink-600/60'}`}>{s.label}</span>
              </li>); })}
          </ol>
        )}
        {(cancelled || failed) && <p className="mt-6 rounded-2xl bg-rose-50 p-5 text-sm text-rose-800">{cancelled ? 'This order was cancelled. If you were charged, a refund will be processed.' : 'Our team will contact you shortly about your order.'}</p>}

        {o.estimatedMinutes && !delivered && !cancelled && <p className="mt-6 text-center text-sm text-ink-600">Estimated delivery time: about <strong>{o.estimatedMinutes} minutes</strong> from order confirmation</p>}
        {o.deliveryOtp && <div className="mt-6 rounded-2xl bg-ink-900 p-5 text-center text-cream-50"><p className="text-xs uppercase tracking-widest text-gold-400">Delivery code - tell your rider</p><p className="mt-1 font-serif text-4xl tracking-[0.3em]">{o.deliveryOtp}</p></div>}
        {o.rider && <div className="mt-6 flex items-center justify-between rounded-2xl bg-white p-5 ring-1 ring-ink-900/5"><span className="flex items-center gap-3"><Truck className="h-5 w-5 text-gold-600" /><span><span className="block text-xs text-ink-600">Your rider</span><strong>{o.rider.name}</strong></span></span>{o.rider.phone && <a href={`tel:${o.rider.phone}`} className="btn-outline !px-4 !py-2 text-xs"><Phone className="h-3.5 w-3.5" />Call</a>}</div>}

        <section className="mt-8 rounded-3xl bg-white p-7 ring-1 ring-ink-900/5">
          <h2 className="mb-4 font-serif text-xl">Your items</h2>
          <ul className="divide-y divide-ink-900/10 text-sm">{o.items.map((i) => <li key={i._id} className="flex justify-between py-3"><span>{i.qty} × {i.name}{i.variantName ? ` (${i.variantName})` : ''}</span><span>{money(i.itemTotal, sym)}</span></li>)}</ul>
          <dl className="mt-4 space-y-1.5 border-t border-ink-900/10 pt-4 text-sm"><div className="flex justify-between"><dt>Subtotal</dt><dd>{money(o.subtotal, sym)}</dd></div><div className="flex justify-between"><dt>Tax</dt><dd>{money(o.tax, sym)}</dd></div><div className="flex justify-between"><dt>Delivery</dt><dd>{money(o.deliveryFee, sym)}</dd></div><div className="flex justify-between text-base font-semibold"><dt>Total</dt><dd>{money(o.total, sym)}</dd></div></dl>
          <p className="mt-3 text-xs text-ink-600">Payment: {o.paymentStatus === 'paid' ? 'Paid' : o.paymentMethod === 'cod' ? 'Cash on delivery' : o.paymentStatus.replace('_', ' ')}</p>
        </section>

        {eligible?.eligible && (
          <section className="mt-10">
            <h2 className="font-serif text-3xl">How did we do?</h2>
            <p className="mb-6 mt-1 text-sm text-ink-600">Your honest feedback helps other guests and helps our kitchen improve.</p>
            <div className="space-y-4">
              {eligible.items.map((it) => (
                <div key={it.orderItemId}>
                  {it.review && reviewing !== it.orderItemId ? (
                    <div className="flex items-center justify-between rounded-2xl bg-white p-5 ring-1 ring-ink-900/5"><span><strong>{it.name}</strong><span className="ml-3"><Stars value={it.review.rating} size="text-sm" /></span>{it.review.status === 'flagged' && <span className="ml-2 text-xs text-amber-700">(awaiting moderation)</span>}</span>{localStorage.getItem(`rms_review_${it.review.id}`) && settings?.allowReviewEdit !== false && <button className="text-xs font-semibold text-gold-700 underline" onClick={() => setReviewing(it.orderItemId)}>Edit</button>}</div>
                  ) : reviewing === it.orderItemId || !it.review ? (
                    <>
                      {!it.review && reviewing !== it.orderItemId ? <button className="flex w-full items-center justify-between rounded-2xl bg-white p-5 text-left ring-1 ring-ink-900/10 hover:ring-gold-500" onClick={() => setReviewing(it.orderItemId)}><strong>{it.name}</strong><span className="text-sm text-gold-700"><span className="inline-flex items-center gap-1">Write a review <ArrowRight className="h-4 w-4" /></span></span></button>
                        : <ReviewForm item={it} existing={it.review ? { ...it.review, id: it.review.id } : undefined} context={{ trackingToken: token }} onDone={() => { setReviewing(null); loadEligible(); }} />}
                    </>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="mt-10 rounded-3xl bg-white p-7 ring-1 ring-ink-900/5">
              <h3 className="font-serif text-xl">Rate the whole experience</h3>
              {fbDone || eligible.feedback ? <p className="mt-3 text-sm text-emerald-700">Thank you - your feedback was recorded.</p> : (
                <form onSubmit={sendFeedback} className="mt-4 space-y-4">
                  {[['overall', 'Overall'], ['food', 'Food quality'], ['packaging', 'Packaging'], ['delivery', 'Delivery']].map(([k, l]) => <div key={k} className="flex items-center justify-between"><span className="text-sm">{l}</span><StarInput value={fb[k]} onChange={(v) => setFb({ ...fb, [k]: v })} label={l} /></div>)}
                  <textarea className="field h-20" placeholder="Anything else you'd like us to know?" maxLength={1000} value={fb.comment} onChange={(e) => setFb({ ...fb, comment: e.target.value })} />
                  <button className="btn-dark" disabled={!fb.overall}>Send feedback</button>
                </form>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
