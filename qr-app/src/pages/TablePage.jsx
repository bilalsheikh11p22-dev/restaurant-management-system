import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { Banknote, CreditCard, Printer, Minus, Plus, ShoppingBag, UtensilsCrossed, ReceiptText, ConciergeBell, X, Search, CheckCircle2, ChefHat, Clock, Droplets, Utensils, Hourglass, RefreshCw, SearchX, Check, Star } from 'lucide-react';
import { api, API_URL, assetUrl, FALLBACK_IMG } from '../lib/apiBase';
import { money } from '../lib/format';
import { Stars } from '../components/Stars';
import { ReviewForm } from '../components/ReviewForm';
import { BillSlip } from '../components/BillSlip';

const ORDER_LABEL = { submitted: 'Sent to kitchen', accepted: 'Accepted', preparing: 'Being prepared', ready: 'Ready - on its way', served: 'Served', completed: 'Completed', cancelled: 'Cancelled' };
const ORDER_TONE = { submitted: 'bg-amber-100 text-amber-800', accepted: 'bg-sky-100 text-sky-800', preparing: 'bg-orange-100 text-orange-800', ready: 'bg-emerald-100 text-emerald-800', served: 'bg-ink-900 text-gold-400', completed: 'bg-ink-900 text-gold-400', cancelled: 'bg-rose-100 text-rose-700' };
const REQUESTS = [['need_waiter', ConciergeBell, 'Call a waiter'], ['need_water', Droplets, 'Water'], ['need_cutlery', Utensils, 'Cutlery'], ['request_bill', ReceiptText, 'Request the bill']];
const REQ_STATUS = { new: 'Sent', accepted: 'Waiter is coming', in_progress: 'On the way' };

const ErrorScreen = ({ code, message }) => (
  <div className="flex min-h-screen flex-col items-center justify-center bg-ink-950 px-8 text-center text-cream-100">
    {React.createElement(code === 'SESSION_EXPIRED' ? Hourglass : code === 'REVOKED_QR' ? RefreshCw : SearchX, { className: 'h-14 w-14 text-gold-400', strokeWidth: 1.5 })}
    <h1 className="mt-5 font-serif text-3xl text-cream-50">{code === 'SESSION_EXPIRED' ? 'Your table session has ended' : code === 'REVOKED_QR' ? 'This QR code was replaced' : code === 'EXPIRED_QR' ? 'This QR code has expired' : 'We couldn’t open this table'}</h1>
    <p className="mt-3 max-w-xs text-sm text-cream-100/70">{message}</p>
    {code === 'SESSION_EXPIRED' && <button className="btn-gold mt-7" onClick={() => { Object.keys(localStorage).filter((k) => k.startsWith('rms_qr_')).forEach((k) => localStorage.removeItem(k)); window.location.reload(); }}>Start a new session</button>}
  </div>
);

export const TablePage = () => {
  const { token } = useParams();
  const sKey = `rms_qr_session_${token}`;
  const cKey = `rms_qr_cart_${token}`;
  const [data, setData] = useState(null);
  const [settings, setSettings] = useState(null);
  const [err, setErr] = useState(null);
  const [tab, setTab] = useState('menu');
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [cart, setCart] = useState(() => { try { return JSON.parse(sessionStorage.getItem(cKey) || '[]'); } catch { return []; } });
  const [picker, setPicker] = useState(null);
  const [showCart, setShowCart] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [notice, setNotice] = useState('');
  const [reviewOrder, setReviewOrder] = useState(null);
  const [reviewMap, setReviewMap] = useState({});
  const [slip, setSlip] = useState(null);
  const [payBusy, setPayBusy] = useState(false);
  const [confirmOnline, setConfirmOnline] = useState(false);

  const sym = settings?.currencySymbol || 'Rs.';

  const load = useCallback(async () => {
    try {
      const sess = localStorage.getItem(sKey);
      const d = await api(`/public/qr/${token}/menu${sess ? `?sessionToken=${sess}` : ''}`);
      localStorage.setItem(sKey, d.session.sessionToken);
      setData(d); setErr(null);
      if (d.bill?.total > 0) api(`/public/qr/${token}/slip?sessionToken=${d.session.sessionToken}`).then((r) => setSlip(r.slip)).catch(() => {}); else setSlip(null);
    } catch (e) { setErr({ code: e.code, message: e.message }); }
  }, [token, sKey]);

  useEffect(() => { document.title = 'Order from your table'; load(); api('/settings').then((d) => setSettings(d.settings)).catch(() => {}); }, [load]);
  useEffect(() => { sessionStorage.setItem(cKey, JSON.stringify(cart)); }, [cart, cKey]);
  useEffect(() => {
    const socket = io(API_URL || window.location.origin, {
      reconnectionAttempts: 3, transports: ['websocket', 'polling'] });
    socket.on('connect', () => socket.emit('join', { tableToken: token }));
    ['order:new', 'order:updated', 'service-request:updated', 'session:settled'].forEach((ev) => socket.on(ev, load));
    const poll = setInterval(load, 25000);
    return () => { socket.disconnect(); clearInterval(poll); };
  }, [token, load]);
  useEffect(() => { if (!notice) return undefined; const t = setTimeout(() => setNotice(''), 3000); return () => clearTimeout(t); }, [notice]);

  const paidNow = slip?.state === 'paid';
  useEffect(() => { if (paidNow) setTab('bill'); }, [paidNow]);

  const sessionToken = data?.session?.sessionToken;
  const settled = data?.session?.status === 'settled';

  const items = useMemo(() => {
    if (!data) return [];
    const term = q.trim().toLowerCase();
    return data.menuItems.filter((i) => (cat === 'all' || (i.categoryId?._id || i.categoryId) === cat) && (!term || `${i.name} ${i.description || ''}`.toLowerCase().includes(term)));
  }, [data, cat, q]);

  if (err) return <ErrorScreen {...err} />;
  if (!data) return <div className="flex min-h-screen items-center justify-center bg-ink-950"><div className="h-10 w-10 animate-spin rounded-full border-2 border-gold-500 border-t-transparent" /></div>;

  const cartCount = cart.reduce((s, c) => s + c.qty, 0);
  const cartTotal = cart.reduce((s, c) => s + c.unitPrice * c.qty, 0);

  const addLine = (item, variant, mods, notes, qty = 1) => {
    const unitPrice = (variant ? variant.price : item.basePrice) + mods.reduce((s, m) => s + m.price, 0);
    setCart((p) => {
      const sig = JSON.stringify(mods.map((m) => m.name).sort());
      const idx = p.findIndex((c) => c.menuItemId === item._id && c.variantName === (variant?.name || '') && c.notes === notes && JSON.stringify(c.selectedModifiers.map((m) => m.name).sort()) === sig);
      if (idx > -1) return p.map((c, i) => (i === idx ? { ...c, qty: Math.min(30, c.qty + qty) } : c));
      return [...p, { menuItemId: item._id, name: item.name, variantName: variant?.name || '', selectedModifiers: mods, notes, qty, unitPrice }];
    });
    setNotice(`${item.name} added`);
  };
  const quick = (item) => (item.variants?.length || item.modifiers?.length ? setPicker({ item, variant: item.variants?.[0] || null, mods: [], notes: '', qty: 1 }) : addLine(item, null, [], ''));
  const changeQty = (i, d) => setCart((p) => p.flatMap((c, k) => (k !== i ? [c] : c.qty + d <= 0 ? [] : [{ ...c, qty: Math.min(30, c.qty + d) }])));

  const placeOrder = async () => {
    setPlacing(true);
    try {
      await api('/public/qr-orders', { method: 'POST', body: { qrToken: token, sessionToken, items: cart.map((c) => ({ menuItemId: c.menuItemId, qty: c.qty, variantName: c.variantName, selectedModifiers: c.selectedModifiers, notes: c.notes })) } });
      setCart([]); setShowCart(false); setTab('orders'); setNotice('Order sent to the kitchen!'); load();
    } catch (e) {
      if (e.code === 'SESSION_EXPIRED') setErr({ code: e.code, message: e.message }); else setNotice(e.message);
    } finally { setPlacing(false); }
  };

  const request = async (type) => {
    try { await api('/public/service-requests', { method: 'POST', body: { qrToken: token, sessionToken, requestType: type } }); setNotice('Request sent - a team member is on the way'); load(); }
    catch (e) { setNotice(e.message); }
  };

  const payOnline = async () => {
    setPayBusy(true);
    try { const r = await api(`/public/qr/${token}/pay-online`, { method: 'POST', body: { sessionToken } }); setSlip(r.slip); setConfirmOnline(false); setNotice('Payment successful!'); load(); }
    catch (e) { setNotice(e.message); } finally { setPayBusy(false); }
  };
  const payCash = async () => {
    setPayBusy(true);
    try { const r = await api(`/public/qr/${token}/pay-cash`, { method: 'POST', body: { sessionToken } }); setSlip(r.slip); setNotice('Bill sent to your waiter and the cashier'); load(); }
    catch (e) { setNotice(e.message); } finally { setPayBusy(false); }
  };
  const startNew = () => { Object.keys(localStorage).filter((k) => k.startsWith('rms_qr_')).forEach((k) => localStorage.removeItem(k)); window.location.reload(); };

  const openReview = async (order) => {
    try {
      const d = await api(`/public/reviews/eligible?qrToken=${token}&sessionToken=${sessionToken}&orderNumber=${order.orderNumber}`);
      setReviewMap((m) => ({ ...m, [order.orderNumber]: d })); setReviewOrder(order.orderNumber);
    } catch (e) { setNotice(e.message); }
  };

  const bill = data.bill;

  return (
    <div className="min-h-screen bg-cream-50 pb-28">
      <header className="sticky top-0 z-30 bg-ink-950 px-5 pb-4 pt-5 text-cream-50 shadow-soft">
        <div className="flex items-center justify-between">
          <div><p className="font-serif text-xl">{settings?.name || 'GourmetHub'}</p><p className="text-[11px] uppercase tracking-[0.25em] text-gold-400">Table {data.table.tableName}</p></div>
          {bill.total > 0 && <button onClick={() => setTab('bill')} className="rounded-full bg-gold-500 px-4 py-2 text-xs font-bold text-ink-950">{bill.due > 0 ? `${money(bill.due, sym)} due` : <span className="inline-flex items-center gap-1"><Check className="h-3.5 w-3.5" />Paid</span>}</button>}
        </div>
        {tab === 'menu' && !settled && (
          <>
            <label className="relative mt-4 block"><span className="sr-only">Search the menu</span><Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-600/60" /><input className="w-full rounded-full bg-cream-50 py-2.5 pl-11 pr-4 text-sm text-ink-900 placeholder-ink-600/50 focus:outline-none" placeholder="Search dishes" value={q} onChange={(e) => setQ(e.target.value)} /></label>
            <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1">
              {[{ _id: 'all', name: 'All' }, ...data.categories].map((c) => <button key={c._id} onClick={() => setCat(c._id)} className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold ${cat === c._id ? 'bg-gold-500 text-ink-950' : 'bg-ink-700 text-cream-100'}`}>{c.name}</button>)}
            </div>
          </>
        )}
      </header>

      {notice && <div role="status" className="fixed inset-x-4 top-24 z-50 mx-auto max-w-md rounded-2xl bg-ink-900 px-5 py-3 text-center text-sm text-cream-50 shadow-soft fade-up">{notice}</div>}

      {settled && tab !== 'orders' && tab !== 'bill' && (
        <div className="p-8 text-center"><CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" /><h2 className="mt-4 font-serif text-3xl">Thank you for dining with us!</h2><p className="mt-2 text-sm text-ink-600">Your bill has been settled. We'd love to hear how everything was.</p><button className="btn-gold mt-6" onClick={() => setTab('orders')}>Rate your meal</button></div>
      )}

      {tab === 'menu' && !settled && (
        <ul className="space-y-3 p-4">
          {items.length === 0 && <li className="py-16 text-center text-sm text-ink-600">No dishes match your search.</li>}
          {items.map((i) => (
            <li key={i._id} className="flex gap-4 rounded-3xl bg-white p-3 shadow-sm ring-1 ring-ink-900/5">
              <img src={assetUrl(i.image) || FALLBACK_IMG} alt="" loading="lazy" className="h-24 w-24 shrink-0 rounded-2xl object-cover" onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} />
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="font-serif text-base font-semibold leading-snug">{i.name}</p>
                <p className="line-clamp-2 text-xs text-ink-600">{i.description}</p>
                <div className="mt-auto flex items-center justify-between pt-2"><span className="text-sm font-semibold text-wine-600">{i.variants?.length ? 'from ' : ''}{money(i.variants?.length ? Math.min(...i.variants.map((v) => v.price)) : i.basePrice, sym)}</span><button onClick={() => quick(i)} aria-label={`Add ${i.name}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-ink-900 text-gold-400"><Plus className="h-4 w-4" /></button></div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {tab === 'orders' && (
        <div className="space-y-4 p-4">
          {data.activeOrders.length === 0 && <p className="py-16 text-center text-sm text-ink-600">No orders yet. Browse the menu to get started.</p>}
          {data.activeOrders.map((o) => (
            <section key={o._id} className="rounded-3xl bg-white p-5 ring-1 ring-ink-900/5">
              <div className="flex items-center justify-between"><p className="text-xs font-bold text-ink-600">{o.orderNumber}</p><span className={`rounded-full px-3 py-1 text-[11px] font-bold ${ORDER_TONE[o.orderStatus]}`}>{ORDER_LABEL[o.orderStatus]}</span></div>
              <ul className="mt-3 space-y-1 text-sm">{o.items.map((it) => <li key={it._id} className="flex justify-between"><span>{it.qty} × {it.name}{it.variantName ? ` (${it.variantName})` : ''}</span><span className="text-ink-600">{money(it.itemTotal, sym)}</span></li>)}</ul>
              {['served', 'completed'].includes(o.orderStatus) && <button className="mt-4 text-sm font-semibold text-gold-700 underline" onClick={() => (reviewOrder === o.orderNumber ? setReviewOrder(null) : openReview(o))}>{reviewOrder === o.orderNumber ? 'Close' : <span className="inline-flex items-center gap-1.5"><Star className="h-4 w-4" />Rate these dishes</span>}</button>}
              {reviewOrder === o.orderNumber && reviewMap[o.orderNumber] && (
                <div className="mt-4 space-y-3">
                  {reviewMap[o.orderNumber].items.map((it) => it.review ? <p key={it.orderItemId} className="text-sm"><strong>{it.name}</strong> <Stars value={it.review.rating} size="text-sm" /> <span className="text-xs text-emerald-700">thanks!</span></p>
                    : <ReviewForm key={it.orderItemId} item={it} context={{ qrToken: token, sessionToken, orderNumber: o.orderNumber }} onDone={() => openReview(o)} />)}
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {tab === 'bill' && (
        <div className="space-y-4 p-4">
          {bill.orders.length === 0 || !slip ? (
            <section className="rounded-3xl bg-white p-6 ring-1 ring-ink-900/5"><h2 className="font-serif text-2xl">Your bill</h2><p className="mt-4 text-sm text-ink-600">Nothing ordered yet.</p></section>
          ) : (
            <>
              <BillSlip slip={slip} />

              {slip.state === 'paid' && (
                <div className="space-y-3">
                  <p className="rounded-2xl bg-emerald-50 p-4 text-center text-sm font-semibold text-emerald-800"><CheckCircle2 className="mr-2 inline h-4 w-4 -mt-0.5" />Payment successful - thank you!</p>
                  <div className="grid grid-cols-2 gap-3">
                    <button className="btn-dark flex items-center justify-center gap-2" onClick={() => window.print()}><Printer className="h-4 w-4" />Print / Save slip</button>
                    <button className="btn-gold" onClick={() => setTab('orders')}>Rate your meal</button>
                  </div>
                  <button className="w-full text-center text-xs font-semibold text-ink-600 underline" onClick={startNew}>Start a new order</button>
                </div>
              )}

              {slip.state === 'awaiting_cash' && (
                <div className="space-y-3">
                  <p className="rounded-2xl bg-amber-50 p-4 text-center text-sm text-amber-900"><Banknote className="mr-2 inline h-4 w-4 -mt-0.5" />Your bill has been sent to the waiter and the cashier. Please keep <strong>{money(slip.due, sym)}</strong> ready - your slip will update here once the cashier receives the cash.</p>
                  {settings?.onlinePaymentEnabled !== false && <button className="btn-outline w-full" onClick={() => setConfirmOnline(true)}>Pay online instead</button>}
                </div>
              )}

              {slip.state === 'unpaid' && (
                <div className="space-y-3">
                  <p className="px-1 text-sm font-semibold">How would you like to pay?</p>
                  {settings?.onlinePaymentEnabled !== false && (
                    <button disabled={payBusy} onClick={() => setConfirmOnline(true)} className="flex w-full items-center gap-4 rounded-2xl bg-white p-5 text-left ring-2 ring-ink-900/10 transition active:scale-[.98] disabled:opacity-50"><CreditCard className="h-6 w-6 text-gold-600" /><span><span className="block font-semibold">Pay online</span><span className="text-xs text-ink-600">Card / wallet - slip is stamped “Payment success” instantly</span></span></button>
                  )}
                  <button disabled={payBusy} onClick={payCash} className="flex w-full items-center gap-4 rounded-2xl bg-white p-5 text-left ring-2 ring-ink-900/10 transition active:scale-[.98] disabled:opacity-50"><Banknote className="h-6 w-6 text-gold-600" /><span><span className="block font-semibold">Pay with cash</span><span className="text-xs text-ink-600">The bill goes to your waiter and the cashier</span></span></button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'help' && (
        <div className="p-4">
          <h2 className="mb-4 px-1 font-serif text-2xl">How can we help?</h2>
          <div className="grid grid-cols-2 gap-3">{REQUESTS.map(([t, Icon, l]) => <button key={t} disabled={settled} onClick={() => request(t)} className="rounded-3xl bg-white p-6 text-center ring-1 ring-ink-900/10 transition active:scale-95 disabled:opacity-40"><Icon className="mx-auto h-8 w-8 text-gold-600" strokeWidth={1.6} /><span className="mt-2 block text-sm font-semibold">{l}</span></button>)}</div>
          {data.activeRequests.length > 0 && <div className="mt-6 space-y-2">{data.activeRequests.map((r) => <p key={r._id} className="flex items-center justify-between rounded-2xl bg-cream-100 px-5 py-3 text-sm"><span>{REQUESTS.find(([t]) => t === r.requestType)?.[2] || r.requestType}</span><span className="flex items-center gap-1.5 text-xs font-semibold text-gold-700"><Clock className="h-3.5 w-3.5" />{REQ_STATUS[r.status]}</span></p>)}</div>}
        </div>
      )}

      {/* cart bar */}
      {cartCount > 0 && tab === 'menu' && !showCart && (
        <button onClick={() => setShowCart(true)} className="fixed inset-x-4 bottom-24 z-40 mx-auto flex max-w-md items-center justify-between rounded-full bg-gold-500 px-6 py-4 font-semibold text-ink-950 shadow-soft"><span className="flex items-center gap-2"><ShoppingBag className="h-5 w-5" />{cartCount} item{cartCount > 1 ? 's' : ''}</span><span>View order · {money(cartTotal, sym)}</span></button>
      )}

      {/* tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-ink-900/10 bg-white pb-[env(safe-area-inset-bottom)]" aria-label="Sections">
        {[['menu', UtensilsCrossed, 'Menu'], ['orders', ChefHat, 'My orders'], ['bill', ReceiptText, 'Bill'], ['help', ConciergeBell, 'Help']].map(([k, Icon, l]) => (
          <button key={k} onClick={() => setTab(k)} aria-current={tab === k ? 'page' : undefined} className={`flex flex-col items-center gap-1 py-3 text-[11px] font-semibold ${tab === k ? 'text-gold-700' : 'text-ink-600'}`}><Icon className="h-5 w-5" />{l}</button>
        ))}
      </nav>

      {/* item picker */}
      {picker && (
        <div className="fixed inset-0 z-50 flex items-end bg-ink-950/70" onClick={() => setPicker(null)}>
          <div className="max-h-[88vh] w-full overflow-y-auto rounded-t-[2rem] bg-cream-50 p-6" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={picker.item.name}>
            <div className="flex items-start justify-between"><h2 className="font-serif text-2xl">{picker.item.name}</h2><button aria-label="Close" onClick={() => setPicker(null)}><X className="h-6 w-6" /></button></div>
            <p className="mt-1 text-sm text-ink-600">{picker.item.description}</p>
            {picker.item.variants?.length > 0 && <div className="mt-5"><p className="mb-2 text-xs font-bold uppercase tracking-wider">Size</p><div className="flex flex-wrap gap-2">{picker.item.variants.map((v) => <button key={v.name} onClick={() => setPicker({ ...picker, variant: v })} className={`rounded-full px-4 py-2 text-sm font-semibold ${picker.variant?.name === v.name ? 'bg-ink-900 text-gold-400' : 'bg-white ring-1 ring-ink-900/15'}`}>{v.name} · {money(v.price, sym)}</button>)}</div></div>}
            {picker.item.modifiers?.length > 0 && <div className="mt-5"><p className="mb-2 text-xs font-bold uppercase tracking-wider">Extras</p>{picker.item.modifiers.map((m) => <label key={m.name} className="mb-2 flex items-center justify-between rounded-2xl bg-white px-4 py-3 text-sm ring-1 ring-ink-900/10"><span className="flex items-center gap-3"><input type="checkbox" className="accent-amber-600" checked={picker.mods.some((x) => x.name === m.name)} onChange={() => setPicker({ ...picker, mods: picker.mods.some((x) => x.name === m.name) ? picker.mods.filter((x) => x.name !== m.name) : [...picker.mods, m] })} />{m.name}</span><span className="text-ink-600">+ {money(m.price, sym)}</span></label>)}</div>}
            <input className="field mt-4" maxLength={200} placeholder="Special instructions (allergies, cooking…)" value={picker.notes} onChange={(e) => setPicker({ ...picker, notes: e.target.value })} />
            <div className="mt-5 flex items-center gap-3">
              <div className="flex items-center rounded-full ring-1 ring-ink-900/20"><button aria-label="Less" className="h-12 w-12" onClick={() => setPicker({ ...picker, qty: Math.max(1, picker.qty - 1) })}><Minus className="mx-auto h-4 w-4" /></button><span className="w-6 text-center font-semibold">{picker.qty}</span><button aria-label="More" className="h-12 w-12" onClick={() => setPicker({ ...picker, qty: Math.min(30, picker.qty + 1) })}><Plus className="mx-auto h-4 w-4" /></button></div>
              <button className="btn-gold flex-1 !py-4" onClick={() => { addLine(picker.item, picker.variant, picker.mods, picker.notes.trim(), picker.qty); setPicker(null); }}>Add · {money(((picker.variant ? picker.variant.price : picker.item.basePrice) + picker.mods.reduce((s, m) => s + m.price, 0)) * picker.qty, sym)}</button>
            </div>
          </div>
        </div>
      )}

      {/* online payment confirm (demo gateway) */}
      {confirmOnline && slip && (
        <div className="fixed inset-0 z-50 flex items-end bg-ink-950/70" onClick={() => !payBusy && setConfirmOnline(false)}>
          <div className="w-full rounded-t-[2rem] bg-cream-50 p-6" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Pay online">
            <div className="flex items-center justify-between"><h2 className="font-serif text-2xl">Pay online</h2><button aria-label="Close" onClick={() => setConfirmOnline(false)}><X className="h-6 w-6" /></button></div>
            <p className="mt-3 text-sm text-ink-600">Table {slip.tableName} · {slip.orderNumbers.length} order{slip.orderNumbers.length > 1 ? 's' : ''}</p>
            <p className="mt-1 font-serif text-4xl">{money(slip.due, sym)}</p>
            <p className="mt-2 text-[11px] text-ink-600">Demo payment gateway - no real money is charged until a live provider is connected.</p>
            <button className="btn-gold mt-5 w-full !py-4" disabled={payBusy} onClick={payOnline}>{payBusy ? 'Processing…' : `Pay ${money(slip.due, sym)}`}</button>
          </div>
        </div>
      )}

      {/* cart sheet */}
      {showCart && (
        <div className="fixed inset-0 z-50 flex items-end bg-ink-950/70" onClick={() => setShowCart(false)}>
          <div className="max-h-[88vh] w-full overflow-y-auto rounded-t-[2rem] bg-cream-50 p-6" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Your order">
            <div className="flex items-center justify-between"><h2 className="font-serif text-2xl">Your order</h2><button aria-label="Close" onClick={() => setShowCart(false)}><X className="h-6 w-6" /></button></div>
            <ul className="mt-4 space-y-3">{cart.map((c, i) => <li key={i} className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4 ring-1 ring-ink-900/5"><div className="min-w-0"><p className="text-sm font-semibold">{c.name}</p><p className="truncate text-xs text-ink-600">{[c.variantName, ...c.selectedModifiers.map((m) => m.name), c.notes].filter(Boolean).join(' · ')}</p></div><div className="flex shrink-0 items-center rounded-full ring-1 ring-ink-900/15"><button aria-label="Less" className="h-8 w-8" onClick={() => changeQty(i, -1)}><Minus className="mx-auto h-3 w-3" /></button><span className="w-5 text-center text-sm font-semibold">{c.qty}</span><button aria-label="More" className="h-8 w-8" onClick={() => changeQty(i, 1)}><Plus className="mx-auto h-3 w-3" /></button></div></li>)}</ul>
            <p className="mt-4 flex justify-between text-sm text-ink-600"><span>Estimated subtotal</span><strong className="text-ink-900">{money(cartTotal, sym)}</strong></p>
            <p className="text-[11px] text-ink-600">Tax and service charge are added on your bill.</p>
            <button className="btn-gold mt-5 w-full !py-4" disabled={placing || !cart.length} onClick={placeOrder}>{placing ? 'Sending…' : 'Send to kitchen'}</button>
          </div>
        </div>
      )}
    </div>
  );
};
