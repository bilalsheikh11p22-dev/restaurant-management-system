import React from 'react';
import { Check } from 'lucide-react';
import { money } from '../lib/format';

const METHOD = { online: 'Online payment', cash: 'Cash', card: 'Card' };
const methodLabel = (m) => String(m || '').split(' + ').map((x) => METHOD[x] || x).join(' + ');

/**
 * Printable table bill. When paid, a big "PAYMENT SUCCESS" watermark is stamped across the slip.
 * When the guest chose cash, the slip says the bill is with the cashier ("CASH PENDING").
 */
export const BillSlip = ({ slip }) => {
  if (!slip) return null;
  const sym = slip.restaurant?.currencySymbol || 'Rs.';
  const paid = slip.state === 'paid';
  const pending = slip.state === 'awaiting_cash';
  return (
    <div id="slip" className="relative overflow-hidden rounded-3xl bg-white p-6 font-mono text-[12px] text-ink-900 shadow-sm ring-1 ring-ink-900/10">
      {(paid || pending) && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <span
            className={`-rotate-[24deg] select-none whitespace-nowrap rounded-xl border-4 px-3 py-1 text-center font-sans font-black uppercase leading-tight tracking-widest ${paid ? 'border-emerald-600/45 text-emerald-600/45' : 'border-amber-600/45 text-amber-600/45'}`}
            style={{ fontSize: paid ? '2rem' : '1.7rem' }}
          >
            {paid ? <><Check className="mr-1 inline h-3.5 w-3.5" />Payment<br />Success</> : <>Cash<br />Pending</>}
          </span>
        </div>
      )}
      <div className="relative z-0">
        <div className="border-b border-dashed border-ink-900/30 pb-3 text-center">
          <p className="font-serif text-lg font-bold">{slip.restaurant?.name || 'Restaurant'}</p>
          {slip.restaurant?.address && <p className="text-[10px] text-ink-600">{slip.restaurant.address}</p>}
          {slip.restaurant?.phone && <p className="text-[10px] text-ink-600">Tel: {slip.restaurant.phone}</p>}
        </div>
        <div className="space-y-0.5 border-b border-dashed border-ink-900/30 py-2 text-[11px]">
          <p className="flex justify-between"><span>Bill</span><span>{slip.billNo}</span></p>
          <p className="flex justify-between"><span>Table</span><span>{slip.tableName}</span></p>
          <p className="flex justify-between"><span>Date</span><span>{new Date(slip.paidAt || slip.requestedAt || Date.now()).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span></p>
        </div>
        <ul className="space-y-1 border-b border-dashed border-ink-900/30 py-2">
          {slip.items.map((it, i) => (
            <li key={i}>
              <span className="flex justify-between gap-2"><span>{it.qty} x {it.name}{it.variantName ? ` (${it.variantName})` : ''}</span><span>{money(it.itemTotal, sym)}</span></span>
              {it.modifiers?.length > 0 && <span className="block pl-4 text-[10px] text-ink-600">+ {it.modifiers.join(', ')}</span>}
            </li>
          ))}
        </ul>
        <dl className="space-y-1 py-2">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(slip.subtotal, sym)}</dd></div>
          {slip.discount > 0 && <div className="flex justify-between"><dt>Discount</dt><dd>- {money(slip.discount, sym)}</dd></div>}
          <div className="flex justify-between"><dt>Tax{slip.restaurant?.taxPercent ? ` (${slip.restaurant.taxPercent}%)` : ''}</dt><dd>{money(slip.tax, sym)}</dd></div>
          {slip.serviceCharge > 0 && <div className="flex justify-between"><dt>Service charge</dt><dd>{money(slip.serviceCharge, sym)}</dd></div>}
          <div className="flex justify-between border-t border-ink-900/30 pt-2 text-sm font-bold"><dt>TOTAL</dt><dd>{money(slip.total, sym)}</dd></div>
        </dl>
        <dl className="space-y-1 border-t border-dashed border-ink-900/30 pt-2 text-[11px]">
          <div className="flex justify-between"><dt>Payment status</dt><dd className="font-bold uppercase">{paid ? 'Paid' : pending ? 'Cash - awaiting cashier' : 'Unpaid'}</dd></div>
          {slip.method && <div className="flex justify-between"><dt>Method</dt><dd>{methodLabel(slip.method)}</dd></div>}
          {paid && slip.tendered > slip.total && slip.method?.includes('cash') && <div className="flex justify-between"><dt>Cash received</dt><dd>{money(slip.tendered, sym)}</dd></div>}
          {paid && slip.changeGiven > 0 && <div className="flex justify-between"><dt>Change</dt><dd>{money(slip.changeGiven, sym)}</dd></div>}
          {paid && slip.transactionRef && <div className="flex justify-between"><dt>Txn ref</dt><dd>{slip.transactionRef}</dd></div>}
          {paid && slip.receivedBy && slip.receivedBy !== 'ONLINE_GATEWAY' && <div className="flex justify-between"><dt>Received by</dt><dd>{slip.receivedBy}</dd></div>}
          {!paid && <div className="flex justify-between text-sm font-bold"><dt>Amount due</dt><dd>{money(slip.due, sym)}</dd></div>}
        </dl>
        <p className="mt-4 text-center text-[10px] text-ink-600">*** Thank you for dining with us! ***</p>
      </div>
    </div>
  );
};
