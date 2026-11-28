import React, { useEffect } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CheckCircle2, Copy } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { money } from '../lib/format';

export const ConfirmationPage = () => {
  const { token } = useParams();
  const { state } = useLocation();
  const { settings } = useSettings();
  const o = state?.order;
  const sym = settings?.currencySymbol || 'Rs.';
  useEffect(() => { document.title = 'Order confirmed'; }, []);
  const link = `${window.location.origin}/track/${token}`;

  return (
    <div className="container-x py-32">
      <div className="mx-auto max-w-xl rounded-[2rem] bg-white p-10 text-center shadow-soft ring-1 ring-ink-900/5">
        <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-500" />
        <h1 className="mt-5 font-serif text-4xl">Thank you!</h1>
        <p className="mt-2 text-ink-600">Your order has been received and our kitchen is on it.</p>
        {o && (
          <div className="mt-7 rounded-2xl bg-cream-100 p-5 text-left text-sm">
            <p className="flex justify-between"><span className="text-ink-600">Order number</span><strong>{o.orderNumber}</strong></p>
            <p className="mt-2 flex justify-between"><span className="text-ink-600">Total</span><strong>{money(o.total, sym)}</strong></p>
            <p className="mt-2 flex justify-between"><span className="text-ink-600">Payment</span>
              <strong>{o.paymentStatus === 'paid' ? <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-600" />Paid online</span> : 'Cash on delivery'}</strong></p>
          </div>
        )}
        <p className="mt-6 text-xs text-ink-600">Keep this private link - it is the only way to track your order.</p>
        <button className="mt-2 inline-flex items-center gap-2 text-xs font-medium text-gold-700 hover:underline" onClick={() => navigator.clipboard?.writeText(link)}><Copy className="h-3.5 w-3.5" />Copy tracking link</button>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link to={`/track/${token}`} className="btn-gold">Track my order</Link>
          <Link to="/menu" className="btn-outline">Order more</Link>
        </div>
      </div>
    </div>
  );
};
