import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { api } from '../lib/apiBase';
import { useSettings } from '../context/SettingsContext';
import { money } from '../lib/format';

/** Shown right after checkout: the outcome of the payment step for this order. */
export const PaymentResultPage = () => {
  const { token } = useParams();
  const { settings } = useSettings();
  const [o, setO] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { document.title = 'Payment status'; api(`/public/orders/track/${token}`).then((d) => setO(d.order)).catch((e) => setError(e.message)); }, [token]);

  const sym = settings?.currencySymbol || 'Rs.';
  const paid = o?.paymentStatus === 'paid';
  const cod = o?.paymentMethod === 'cod';
  const Icon = error ? XCircle : paid || cod ? CheckCircle2 : Clock;

  return (
    <div className="container-x py-36">
      <div className="mx-auto max-w-md rounded-[2rem] bg-white p-10 text-center shadow-soft ring-1 ring-ink-900/5">
        <Icon className={`mx-auto h-16 w-16 ${error ? 'text-wine-500' : paid || cod ? 'text-emerald-500' : 'text-amber-500'}`} />
        <h1 className="mt-5 font-serif text-3xl">{error ? 'We couldn’t load this payment' : paid ? 'Payment successful' : cod ? 'Pay on delivery' : 'Payment pending'}</h1>
        {error && <p className="mt-2 text-sm text-ink-600">{error}</p>}
        {o && (
          <div className="mt-6 space-y-2 rounded-2xl bg-cream-100 p-5 text-left text-sm">
            <p className="flex justify-between"><span className="text-ink-600">Order</span><strong>{o.orderNumber}</strong></p>
            <p className="flex justify-between"><span className="text-ink-600">Method</span><strong>{cod ? 'Cash on delivery' : 'Online payment'}</strong></p>
            <p className="flex justify-between"><span className="text-ink-600">{paid ? 'Paid' : 'Amount due'}</span><strong>{money(o.total, sym)}</strong></p>
          </div>
        )}
        {cod && <p className="mt-4 text-xs text-ink-600">Please keep the exact amount ready for the rider.</p>}
        <div className="mt-8 flex flex-col gap-3"><Link to={`/track/${token}`} className="btn-gold">Track my order</Link><Link to="/menu" className="btn-outline">Back to the menu</Link></div>
      </div>
    </div>
  );
};
