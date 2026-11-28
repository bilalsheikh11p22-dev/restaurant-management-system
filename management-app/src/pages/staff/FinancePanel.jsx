import React, { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '../../lib/apiBase';
import { useAuth } from '../../context/AuthContext';
import { Card, Stat, Btn, Badge, Modal, Tabs, PageHeader, Empty, Table, Field, inputCls, money, fmtDate } from '../../components/ui';

const codTone = { collected: 'amber', handed_over: 'blue', reconciled: 'green', discrepancy: 'red' };

export const FinancePanel = () => {
  const { user } = useAuth();
  const isManager = ['owner', 'manager'].includes(user.role);
  const [tab, setTab] = useState(isManager ? 'cod' : 'payments');
  const [cod, setCod] = useState({ orders: [], outstanding: 0 });
  const [payments, setPayments] = useState([]);
  const [refundForm, setRefundForm] = useState(null);
  const [search, setSearch] = useState('');
  const [found, setFound] = useState([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const reqs = [apiFetch('/payments?range=month')];
      if (isManager) reqs.push(apiFetch('/manager/cod'));
      const [p, c] = await Promise.all(reqs);
      setPayments(p.payments); if (c) setCod(c); setError('');
    } catch (e) { setError(e.message); }
  }, [isManager]);
  useEffect(() => { load(); }, [load]);

  const act = async (fn) => { try { await fn(); await load(); } catch (e) { alert(e.message); } };

  const handover = (o) => {
    const amount = prompt(`Cash received from ${o.cod.collectedBy?.name || 'rider'} for ${o.orderNumber} (collected Rs. ${o.cod.collectedAmount}):`, String(o.cod.collectedAmount));
    if (amount === null) return;
    act(() => apiFetch(`/manager/cod/${o._id}/handover`, { method: 'POST', body: { amount: Number(amount) } }));
  };
  const reconcile = (o) => {
    const diff = o.cod.handedOverAmount - o.total;
    const note = diff !== 0 ? prompt(`Cash is ${diff < 0 ? 'short' : 'over'} by Rs. ${Math.abs(diff)}. Explain the discrepancy:`) : '';
    if (diff !== 0 && !note) return;
    act(() => apiFetch(`/manager/cod/${o._id}/reconcile`, { method: 'POST', body: { note } }));
  };

  const searchOrders = async () => {
    try { const d = await apiFetch(`/orders?search=${encodeURIComponent(search)}`); setFound(d.orders.filter((o) => o.paidAmount > 0)); } catch (e) { alert(e.message); }
  };
  const submitRefund = () => act(async () => {
    const r = await apiFetch(`/orders/${refundForm.order._id}/refund`, { method: 'POST', body: { amount: Number(refundForm.amount), reason: refundForm.reason, method: refundForm.method } });
    alert(r.pendingApproval ? 'Refund submitted - waiting for manager approval.' : 'Refund completed.');
    setRefundForm(null); setFound([]); setSearch('');
  });
  const decide = (p, approve) => act(() => apiFetch(`/payments/${p._id}/decision`, { method: 'POST', body: { approve, note: approve ? undefined : prompt('Reason for rejecting:') || undefined } }));

  const pendingRefunds = payments.filter((p) => p.type === 'refund' && p.status === 'pending_approval');

  return (
    <div>
      <PageHeader title="Payments & COD" subtitle="Tender records, refunds, and cash-on-delivery reconciliation">
        <Btn variant="ghost" onClick={load}>Refresh</Btn>
      </PageHeader>
      {error && <p className="text-rose-400 text-xs mb-3">{error}</p>}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {isManager && <Stat label="COD cash with riders / unreconciled" value={money(cod.outstanding)} tone={cod.outstanding ? 'warn' : 'default'} hint={`${cod.orders.filter((o) => ['collected', 'handed_over'].includes(o.cod.status)).length} orders`} />}
        <Stat label="Payments (30d)" value={money(payments.filter((p) => p.type === 'payment' && p.status === 'completed').reduce((s, p) => s + p.amount, 0))} tone="good" />
        <Stat label="Refunds (30d)" value={money(payments.filter((p) => p.type === 'refund' && p.status === 'completed').reduce((s, p) => s + p.amount, 0))} tone="bad" />
        {isManager && <Stat label="Refunds awaiting approval" value={pendingRefunds.length} tone={pendingRefunds.length ? 'warn' : 'default'} />}
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[...(isManager ? [['cod', 'COD reconciliation'], ['approvals', `Refund approvals (${pendingRefunds.length})`]] : []), ['payments', 'Payment history'], ['refund', 'Issue a refund']]} />

      {tab === 'cod' && (
        <Card title="Cash on delivery: collected → handed over → reconciled">
          {cod.orders.length === 0 ? <Empty>No COD cash waiting.</Empty> : (
            <Table head={['Order', 'Rider', 'Expected', 'Collected', 'Handed over', 'Status', '']}>
              {cod.orders.map((o) => (
                <tr key={o._id} className="text-slate-200">
                  <td className="py-2.5 pr-4 font-bold">{o.orderNumber}</td><td className="pr-4">{o.cod.collectedBy?.name || '-'}</td>
                  <td className="pr-4">{money(o.total)}</td><td className="pr-4">{money(o.cod.collectedAmount)}</td>
                  <td className="pr-4">{o.cod.handedOverAmount != null ? money(o.cod.handedOverAmount) : '-'}</td>
                  <td className="pr-4"><Badge tone={codTone[o.cod.status]}>{o.cod.status.replace('_', ' ')}</Badge>{o.cod.discrepancy ? <span className="text-rose-400 ml-2">Δ {o.cod.discrepancy}</span> : null}</td>
                  <td>
                    {o.cod.status === 'collected' && <Btn onClick={() => handover(o)}>Receive cash</Btn>}
                    {o.cod.status === 'handed_over' && <Btn variant="good" onClick={() => reconcile(o)}>Reconcile</Btn>}
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}

      {tab === 'approvals' && (
        <Card title="Refunds waiting for approval">
          {pendingRefunds.length === 0 ? <Empty>Nothing waiting.</Empty> : pendingRefunds.map((p) => (
            <div key={p._id} className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-slate-700/50 last:border-0 text-xs">
              <div><p className="font-bold text-white">{p.orderNumber} · {money(p.amount)}</p><p className="text-slate-400">{p.reason} — requested by {p.receivedBy}, {fmtDate(p.createdAt)}</p></div>
              <div className="flex gap-2"><Btn variant="good" onClick={() => decide(p, true)}>Approve</Btn><Btn variant="danger" onClick={() => decide(p, false)}>Reject</Btn></div>
            </div>
          ))}
        </Card>
      )}

      {tab === 'payments' && (
        <Card>
          {payments.length === 0 ? <Empty>No payments recorded.</Empty> : (
            <Table head={['Date', 'Order', 'Type', 'Method', 'Amount', 'Status', 'By', 'Reference']}>
              {payments.map((p) => (
                <tr key={p._id} className="text-slate-200">
                  <td className="py-2 pr-4 text-slate-500">{fmtDate(p.createdAt)}</td><td className="pr-4 font-bold">{p.orderNumber}</td>
                  <td className="pr-4"><Badge tone={p.type === 'refund' ? 'red' : 'green'}>{p.type}</Badge></td><td className="pr-4 capitalize">{p.method}</td>
                  <td className="pr-4 font-bold">{p.type === 'refund' ? '-' : ''}{money(p.amount)}</td><td className="pr-4">{p.status.replace('_', ' ')}</td>
                  <td className="pr-4">{p.receivedBy}</td><td>{p.transactionRef}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}

      {tab === 'refund' && (
        <Card title="Find the paid order to refund">
          <div className="flex gap-2 mb-4"><input className={inputCls} placeholder="Order number, customer name or phone" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && searchOrders()} /><Btn onClick={searchOrders}>Search</Btn></div>
          {found.map((o) => (
            <div key={o._id} className="flex items-center justify-between py-2.5 border-b border-slate-700/50 text-xs text-slate-200">
              <span><strong>{o.orderNumber}</strong> · paid {money(o.paidAmount)} · {o.orderType.replace('_', ' ')}</span>
              <Btn variant="ghost" onClick={() => setRefundForm({ order: o, amount: o.paidAmount, reason: '', method: o.paymentMethod === 'cod' ? 'cash' : o.paymentMethod })}>Refund</Btn>
            </div>
          ))}
        </Card>
      )}

      {refundForm && (
        <Modal title={`Refund ${refundForm.order.orderNumber}`} onClose={() => setRefundForm(null)}>
          <div className="space-y-3">
            <Field label={`Amount (max ${money(refundForm.order.paidAmount)})`}><input type="number" className={inputCls} value={refundForm.amount} onChange={(e) => setRefundForm({ ...refundForm, amount: e.target.value })} /></Field>
            <Field label="Refund via"><select className={inputCls} value={refundForm.method} onChange={(e) => setRefundForm({ ...refundForm, method: e.target.value })}><option value="cash">Cash</option><option value="card">Card</option><option value="digital">Digital</option></select></Field>
            <Field label="Reason *"><input className={inputCls} value={refundForm.reason} onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })} /></Field>
            <p className="text-[11px] text-slate-500">Cashier refunds above the configured limit need a manager's approval.</p>
            <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setRefundForm(null)}>Cancel</Btn><Btn variant="danger" onClick={submitRefund}>Submit refund</Btn></div>
          </div>
        </Modal>
      )}
    </div>
  );
};
