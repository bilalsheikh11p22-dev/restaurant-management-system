import React from 'react';
import { Check } from 'lucide-react';

const METHOD = { online: 'Online payment', cash: 'Cash', card: 'Card' };
const label = (m) => String(m || '').split(' + ').map((x) => METHOD[x] || x).join(' + ');

/** Table bill slip (all orders of one table). Paid slips carry a "PAYMENT SUCCESS" watermark. */
export const BillSlip = ({ slip, id = 'slip' }) => {
  if (!slip) return null;
  const sym = slip.restaurant?.currencySymbol || 'Rs.';
  const m = (n) => `${sym} ${Number(n || 0).toLocaleString('en-US')}`;
  const paid = slip.state === 'paid';
  const pending = slip.state === 'awaiting_cash';
  return (
    <div id={id} className="relative overflow-hidden rounded-2xl bg-white p-5 font-mono text-[11px] text-slate-900">
      {(paid || pending) && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <span
            className={`-rotate-[24deg] select-none whitespace-nowrap rounded-xl border-4 px-3 py-1 text-center font-sans font-black uppercase leading-tight tracking-widest ${paid ? 'border-emerald-600/45 text-emerald-600/45' : 'border-amber-600/45 text-amber-600/45'}`}
            style={{ fontSize: paid ? '1.8rem' : '1.5rem' }}
          >
            {paid ? <><Check className="mr-1 inline h-3.5 w-3.5" />Payment<br />Success</> : <>Cash<br />Pending</>}
          </span>
        </div>
      )}
      <div className="relative z-0">
        <div className="border-b border-dashed border-slate-400 pb-2 text-center">
          <p className="font-sans text-base font-extrabold">{slip.restaurant?.name || 'Restaurant'}</p>
          {slip.restaurant?.address && <p className="text-[10px] text-slate-500">{slip.restaurant.address}</p>}
          {slip.restaurant?.phone && <p className="text-[10px] text-slate-500">Tel: {slip.restaurant.phone}</p>}
        </div>
        <div className="space-y-0.5 border-b border-dashed border-slate-400 py-2">
          <p className="flex justify-between"><span>Bill</span><span>{slip.billNo}</span></p>
          <p className="flex justify-between"><span>Table</span><span>{slip.tableName}</span></p>
          <p className="flex justify-between"><span>Date</span><span>{new Date(slip.paidAt || slip.requestedAt || Date.now()).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span></p>
        </div>
        <ul className="space-y-1 border-b border-dashed border-slate-400 py-2">
          {slip.items.map((it, i) => (
            <li key={i}>
              <span className="flex justify-between gap-2"><span>{it.qty}x {it.name}{it.variantName ? ` (${it.variantName})` : ''}</span><span>{m(it.itemTotal)}</span></span>
              {it.modifiers?.length > 0 && <span className="block pl-4 text-[10px] text-slate-500">+ {it.modifiers.join(', ')}</span>}
            </li>
          ))}
        </ul>
        <dl className="space-y-1 py-2">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{m(slip.subtotal)}</dd></div>
          {slip.discount > 0 && <div className="flex justify-between"><dt>Discount</dt><dd>- {m(slip.discount)}</dd></div>}
          <div className="flex justify-between"><dt>Tax</dt><dd>{m(slip.tax)}</dd></div>
          {slip.serviceCharge > 0 && <div className="flex justify-between"><dt>Service charge</dt><dd>{m(slip.serviceCharge)}</dd></div>}
          <div className="flex justify-between border-t border-slate-400 pt-1 text-xs font-bold"><dt>TOTAL</dt><dd>{m(slip.total)}</dd></div>
        </dl>
        <dl className="space-y-1 border-t border-dashed border-slate-400 pt-2">
          <div className="flex justify-between"><dt>Status</dt><dd className="font-bold uppercase">{paid ? 'Paid' : pending ? 'Cash - awaiting cashier' : 'Unpaid'}</dd></div>
          {slip.method && <div className="flex justify-between"><dt>Method</dt><dd>{label(slip.method)}</dd></div>}
          {paid && slip.method?.includes('cash') && slip.tendered > 0 && <div className="flex justify-between"><dt>Cash received</dt><dd>{m(slip.tendered)}</dd></div>}
          {paid && slip.changeGiven > 0 && <div className="flex justify-between"><dt>Change</dt><dd>{m(slip.changeGiven)}</dd></div>}
          {paid && slip.transactionRef && <div className="flex justify-between"><dt>Txn ref</dt><dd>{slip.transactionRef}</dd></div>}
          {paid && slip.receivedBy && slip.receivedBy !== 'ONLINE_GATEWAY' && <div className="flex justify-between"><dt>Received by</dt><dd>{slip.receivedBy}</dd></div>}
          {!paid && <div className="flex justify-between text-xs font-bold"><dt>Amount due</dt><dd>{m(slip.due)}</dd></div>}
        </dl>
        <p className="mt-3 text-center text-[10px] text-slate-500">*** Thank you for dining with us! ***</p>
      </div>
    </div>
  );
};
