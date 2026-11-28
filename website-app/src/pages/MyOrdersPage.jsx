import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCustomer } from '../context/CustomerContext';
import { api } from '../lib/apiBase';
import { myOrders, money } from '../lib/format';

const LABEL = { submitted: 'Received', accepted: 'Confirmed', preparing: 'Preparing', ready: 'Ready', out_for_delivery: 'On the way', delivered: 'Delivered', completed: 'Completed', cancelled: 'Cancelled' };

export const MyOrdersPage = () => {
  const [rows, setRows] = useState(myOrders().map((o) => ({ ...o, status: null })));
  const [manual, setManual] = useState('');
  const { customer, logout } = useCustomer();
  const [account, setAccount] = useState([]);
  useEffect(() => { if (customer) api('/customer/orders').then((d) => setAccount(d.orders)).catch(() => {}); else setAccount([]); }, [customer]);
  const deviceNums = new Set(rows.map((r) => r.orderNumber));
  const accountOnly = account.filter((o) => !deviceNums.has(o.orderNumber));
  useEffect(() => {
    document.title = 'My orders';
    myOrders().forEach((o) => api(`/public/orders/track/${o.token}`).then((d) => setRows((r) => r.map((x) => (x.token === o.token ? { ...x, status: d.order.orderStatus } : x)))).catch(() => setRows((r) => r.map((x) => (x.token === o.token ? { ...x, status: 'unavailable' } : x)))));
  }, []);

  return (
    <div className="container-x pb-24 pt-32">
      <div className="mx-auto max-w-2xl">
        <h1 className="font-serif text-4xl">My orders</h1>
        {customer ? (
          <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-ink-600">Signed in as <strong>{customer.name}</strong> · orders placed with your account appear here. <button onClick={logout} className="font-semibold text-gold-700 underline">Sign out</button></p>
        ) : (
          <p className="mt-2 text-sm text-ink-600">Orders placed from this device appear here. <Link to="/login" className="font-semibold text-gold-700 underline">Sign in</Link> to keep them on your account.</p>
        )}
        <div className="mt-8 space-y-3">
          {rows.length === 0 && <p className="rounded-2xl bg-cream-100 p-8 text-center text-ink-600">You haven't placed an order from this device yet. <Link to="/menu" className="font-semibold text-gold-700 underline">Browse the menu</Link></p>}
          {rows.map((o) => (
            <Link key={o.token} to={`/track/${o.token}`} className="flex items-center justify-between rounded-2xl bg-white p-5 ring-1 ring-ink-900/5 transition hover:ring-gold-500">
              <span><strong className="block">{o.orderNumber}</strong><span className="text-xs text-ink-600">{new Date(o.placedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · {money(o.total)}</span></span>
              <span className="rounded-full bg-cream-100 px-3 py-1 text-xs font-semibold">{o.status ? (LABEL[o.status] || o.status) : '…'}</span>
            </Link>
          ))}
        </div>
        {accountOnly.length > 0 && (
          <div className="mt-8 space-y-3">
            <h2 className="font-serif text-xl">Account orders</h2>
            {accountOnly.map((o) => (
              <div key={o.orderNumber} className="flex items-center justify-between rounded-2xl bg-white p-5 ring-1 ring-ink-900/5">
                <span><strong className="block">{o.orderNumber}</strong><span className="text-xs text-ink-600">{new Date(o.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · {money(o.total)} · {o.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}</span></span>
                <span className="rounded-full bg-cream-100 px-3 py-1 text-xs font-semibold">{LABEL[o.orderStatus] || o.orderStatus}</span>
              </div>
            ))}
          </div>
        )}
        <form className="mt-10 rounded-2xl bg-cream-100 p-6" onSubmit={(e) => { e.preventDefault(); const t = manual.trim().split('/').pop(); if (t) window.location.href = `/track/${t}`; }}>
          <label className="text-sm font-semibold">Have a tracking link or code?<div className="mt-2 flex gap-2"><input className="field" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Paste your tracking link" /><button className="btn-dark shrink-0">Track</button></div></label>
        </form>
      </div>
    </div>
  );
};
