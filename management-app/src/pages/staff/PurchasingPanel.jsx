import React, { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '../../lib/apiBase';
import { Card, Stat, Btn, Badge, Modal, Tabs, PageHeader, Empty, Table, Field, inputCls, money, fmtDate } from '../../components/ui';

const poTone = { draft: 'slate', pending_approval: 'amber', approved: 'blue', partially_received: 'amber', received: 'green', cancelled: 'red' };

export const PurchasingPanel = () => {
  const [tab, setTab] = useState('orders');
  const [suppliers, setSuppliers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [report, setReport] = useState(null);
  const [valuation, setValuation] = useState(null);
  const [supplierForm, setSupplierForm] = useState(null);
  const [poForm, setPoForm] = useState(null);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [s, o, i, r, v] = await Promise.all([
        apiFetch('/purchasing/suppliers?all=true'), apiFetch('/purchasing/orders'), apiFetch('/inventory/ingredients'),
        apiFetch('/purchasing/reports/suppliers'), apiFetch('/purchasing/reports/valuation')
      ]);
      setSuppliers(s.suppliers); setOrders(o.orders); setIngredients(i.ingredients); setReport(r); setValuation(v); setError('');
      setDetail((d) => (d ? o.orders.find((x) => x._id === d._id) || null : d));
    } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (fn) => { try { await fn(); await load(); } catch (e) { alert(e.message); } };

  const saveSupplier = () => act(async () => {
    const { _id, ...body } = supplierForm;
    await apiFetch(_id ? `/purchasing/suppliers/${_id}` : '/purchasing/suppliers', { method: _id ? 'PUT' : 'POST', body });
    setSupplierForm(null);
  });

  const savePo = () => act(async () => {
    await apiFetch('/purchasing/orders', { method: 'POST', body: { supplierId: poForm.supplierId, expectedDate: poForm.expectedDate || undefined, notes: poForm.notes, items: poForm.items.filter((i) => i.ingredientId && Number(i.qty) > 0) } });
    setPoForm(null);
  });

  const openPo = () => setPoForm({ supplierId: suppliers.find((s) => s.isActive)?._id || '', expectedDate: '', notes: '', items: [{ ingredientId: '', qty: '', unitCost: '' }] });
  const setItem = (idx, k, v) => setPoForm((f) => ({ ...f, items: f.items.map((it, i) => (i === idx ? { ...it, [k]: v, ...(k === 'ingredientId' ? { unitCost: ingredients.find((x) => x._id === v)?.unitCost ?? '' } : {}) } : it)) }));

  const receive = (po) => {
    const lines = po.items.map((i) => ({ ingredientId: i.ingredientId, name: i.name, open: i.qty - i.receivedQty }))
      .filter((l) => l.open > 0)
      .map((l) => ({ ...l, qty: Number(prompt(`Received quantity for ${l.name} (open: ${l.open})`, String(l.open)) || 0) }))
      .filter((l) => l.qty > 0);
    if (!lines.length) return;
    act(() => apiFetch(`/purchasing/orders/${po._id}/receive`, { method: 'POST', body: { lines: lines.map(({ ingredientId, qty }) => ({ ingredientId, qty })) } }));
  };
  const invoice = (po) => {
    const invoiceNumber = prompt('Supplier invoice number:'); if (!invoiceNumber) return;
    const amount = Number(prompt('Invoice amount (Rs.):', String(po.receivedValue))); if (!amount) return;
    act(() => apiFetch(`/purchasing/orders/${po._id}/invoices`, { method: 'POST', body: { invoiceNumber, amount } }));
  };
  const pay = (po) => {
    const amount = Number(prompt(`Payment to ${po.supplierName} (outstanding Rs. ${po.outstanding}):`, String(po.outstanding))); if (!amount) return;
    const method = prompt('Method (cash / bank / cheque):', 'bank') || 'cash';
    act(() => apiFetch(`/purchasing/orders/${po._id}/payments`, { method: 'POST', body: { amount, method } }));
  };
  const returnGoods = (po) => {
    const lines = po.items.filter((i) => i.receivedQty - i.returnedQty > 0)
      .map((i) => ({ ingredientId: i.ingredientId, qty: Number(prompt(`Return qty of ${i.name} (max ${i.receivedQty - i.returnedQty}); 0 to skip`, '0') || 0) }))
      .filter((l) => l.qty > 0);
    if (!lines.length) return;
    const reason = prompt('Reason for return:', 'Damaged / quality issue'); if (!reason) return;
    act(() => apiFetch(`/purchasing/orders/${po._id}/returns`, { method: 'POST', body: { lines, reason } }));
  };

  return (
    <div>
      <PageHeader title="Suppliers & Purchasing" subtitle="Purchase orders, goods receiving, supplier payments and stock valuation (weighted-average cost)">
        {tab === 'suppliers' ? <Btn onClick={() => setSupplierForm({ name: '', contactPerson: '', phone: '', email: '', address: '', paymentTermsDays: 0 })}>+ Supplier</Btn> : <Btn onClick={openPo}>+ Purchase Order</Btn>}
      </PageHeader>
      {error && <p className="text-rose-400 text-xs mb-3">{error}</p>}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <Stat label="Open purchase orders" value={orders.filter((o) => ['approved', 'partially_received', 'pending_approval'].includes(o.status)).length} />
        <Stat label="Outstanding to suppliers" value={money(report?.totalOutstanding)} tone={report?.totalOutstanding ? 'warn' : 'default'} />
        <Stat label="Stock value" value={money(valuation?.totalValue)} hint="weighted average" />
        <Stat label="Active suppliers" value={suppliers.filter((s) => s.isActive).length} />
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[['orders', 'Purchase orders'], ['suppliers', 'Suppliers'], ['reports', 'Reports & valuation']]} />

      {tab === 'orders' && (
        <Card>
          {orders.length === 0 ? <Empty>No purchase orders yet.</Empty> : (
            <Table head={['PO', 'Supplier', 'Status', 'Ordered', 'Received', 'Outstanding', 'Date', '']}>
              {orders.map((o) => (
                <tr key={o._id} className="text-slate-200">
                  <td className="py-2.5 pr-4 font-bold">{o.poNumber}</td><td className="pr-4">{o.supplierName}</td>
                  <td className="pr-4"><Badge tone={poTone[o.status]}>{o.status.replace('_', ' ')}</Badge></td>
                  <td className="pr-4">{money(o.orderedTotal)}</td><td className="pr-4">{money(o.receivedValue)}</td>
                  <td className={`pr-4 font-bold ${o.outstanding > 0 ? 'text-amber-400' : ''}`}>{money(o.outstanding)}</td>
                  <td className="pr-4 text-slate-500">{fmtDate(o.createdAt)}</td>
                  <td><Btn variant="ghost" onClick={() => setDetail(o)}>Open</Btn></td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}

      {tab === 'suppliers' && (
        <Card>
          {suppliers.length === 0 ? <Empty>No suppliers yet.</Empty> : (
            <Table head={['Supplier', 'Contact', 'Phone', 'Terms', 'Status', '']}>
              {suppliers.map((s) => (
                <tr key={s._id} className="text-slate-200">
                  <td className="py-2.5 pr-4 font-bold">{s.name}</td><td className="pr-4">{s.contactPerson}</td><td className="pr-4">{s.phone}</td>
                  <td className="pr-4">{s.paymentTermsDays} days</td><td className="pr-4"><Badge tone={s.isActive ? 'green' : 'slate'}>{s.isActive ? 'active' : 'inactive'}</Badge></td>
                  <td className="flex gap-1.5 py-2">
                    <Btn variant="ghost" onClick={() => setSupplierForm(s)}>Edit</Btn>
                    <Btn variant={s.isActive ? 'danger' : 'good'} onClick={() => act(() => apiFetch(`/purchasing/suppliers/${s._id}`, { method: 'PUT', body: { isActive: !s.isActive } }))}>{s.isActive ? 'Deactivate' : 'Reactivate'}</Btn>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}

      {tab === 'reports' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Card title="Supplier-wise purchases & payables">
            {report?.rows?.length ? (
              <Table head={['Supplier', 'POs', 'Purchased', 'Returned', 'Paid', 'Outstanding']}>
                {report.rows.map((r) => (
                  <tr key={r.supplierId} className="text-slate-200"><td className="py-2 pr-4 font-bold">{r.name}</td><td className="pr-4">{r.orders}</td><td className="pr-4">{money(r.purchased)}</td><td className="pr-4">{money(r.returned)}</td><td className="pr-4">{money(r.paid)}</td><td className="font-bold text-amber-400">{money(r.outstanding)}</td></tr>
                ))}
              </Table>
            ) : <Empty>Nothing purchased yet.</Empty>}
          </Card>
          <Card title="Stock valuation (weighted average)">
            {valuation?.rows?.length ? (
              <Table head={['Ingredient', 'On hand', 'Avg cost', 'Value']}>
                {valuation.rows.map((r) => (
                  <tr key={r.id} className="text-slate-200"><td className="py-2 pr-4">{r.name}</td><td className="pr-4">{r.qty} {r.unit}</td><td className="pr-4">{money(r.avgCost)}</td><td className="font-bold">{money(r.value)}</td></tr>
                ))}
              </Table>
            ) : <Empty>No stock.</Empty>}
          </Card>
        </div>
      )}

      {supplierForm && (
        <Modal title={supplierForm._id ? 'Edit supplier' : 'New supplier'} onClose={() => setSupplierForm(null)}>
          <div className="space-y-3">
            {[['name', 'Name *'], ['contactPerson', 'Contact person'], ['phone', 'Phone'], ['email', 'Email'], ['address', 'Address']].map(([k, l]) => (
              <Field key={k} label={l}><input className={inputCls} value={supplierForm[k] || ''} onChange={(e) => setSupplierForm({ ...supplierForm, [k]: e.target.value })} /></Field>
            ))}
            <Field label="Payment terms (days)"><input type="number" className={inputCls} value={supplierForm.paymentTermsDays || 0} onChange={(e) => setSupplierForm({ ...supplierForm, paymentTermsDays: Number(e.target.value) })} /></Field>
            <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setSupplierForm(null)}>Cancel</Btn><Btn onClick={saveSupplier}>Save</Btn></div>
          </div>
        </Modal>
      )}

      {poForm && (
        <Modal title="New purchase order" onClose={() => setPoForm(null)} wide>
          <div className="grid sm:grid-cols-2 gap-3 mb-3">
            <Field label="Supplier"><select className={inputCls} value={poForm.supplierId} onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })}>{suppliers.filter((s) => s.isActive).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></Field>
            <Field label="Expected delivery"><input type="date" className={inputCls} value={poForm.expectedDate} onChange={(e) => setPoForm({ ...poForm, expectedDate: e.target.value })} /></Field>
          </div>
          <div className="space-y-2">
            {poForm.items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <select className={`${inputCls} col-span-6`} value={it.ingredientId} onChange={(e) => setItem(idx, 'ingredientId', e.target.value)}>
                  <option value="">Ingredient…</option>{ingredients.map((i) => <option key={i._id} value={i._id}>{i.name} ({i.unit})</option>)}
                </select>
                <input type="number" className={`${inputCls} col-span-3`} placeholder="Qty" value={it.qty} onChange={(e) => setItem(idx, 'qty', e.target.value)} />
                <input type="number" className={`${inputCls} col-span-3`} placeholder="Unit cost" value={it.unitCost} onChange={(e) => setItem(idx, 'unitCost', e.target.value)} />
              </div>
            ))}
          </div>
          <div className="flex justify-between items-center mt-3">
            <Btn variant="ghost" onClick={() => setPoForm({ ...poForm, items: [...poForm.items, { ingredientId: '', qty: '', unitCost: '' }] })}>+ Add line</Btn>
            <p className="text-xs text-slate-300">Total: <strong>{money(poForm.items.reduce((s, i) => s + Number(i.qty || 0) * Number(i.unitCost || 0), 0))}</strong></p>
          </div>
          <div className="flex justify-end gap-2 mt-4"><Btn variant="ghost" onClick={() => setPoForm(null)}>Cancel</Btn><Btn onClick={savePo}>Create order</Btn></div>
        </Modal>
      )}

      {detail && (
        <Modal title={`${detail.poNumber} · ${detail.supplierName}`} onClose={() => setDetail(null)} wide>
          <div className="flex flex-wrap gap-2 mb-3 items-center">
            <Badge tone={poTone[detail.status]}>{detail.status.replace('_', ' ')}</Badge>
            <span className="text-xs text-slate-400">Ordered {money(detail.orderedTotal)} · Received {money(detail.receivedValue)} · Returned {money(detail.returnedValue)} · Paid {money(detail.paidTotal)} · <strong className="text-amber-400">Outstanding {money(detail.outstanding)}</strong></span>
          </div>
          <Table head={['Item', 'Ordered', 'Received', 'Returned', 'Unit cost']}>
            {detail.items.map((i) => <tr key={i.ingredientId} className="text-slate-200"><td className="py-2 pr-4">{i.name}</td><td className="pr-4">{i.qty} {i.unit}</td><td className="pr-4">{i.receivedQty}</td><td className="pr-4">{i.returnedQty}</td><td>{money(i.unitCost)}</td></tr>)}
          </Table>
          <div className="flex flex-wrap gap-2 mt-4">
            {detail.status === 'pending_approval' && <><Btn variant="good" onClick={() => act(() => apiFetch(`/purchasing/orders/${detail._id}/approval`, { method: 'POST', body: { approve: true } }))}>Approve</Btn><Btn variant="danger" onClick={() => act(() => apiFetch(`/purchasing/orders/${detail._id}/approval`, { method: 'POST', body: { approve: false } }))}>Reject</Btn></>}
            {['approved', 'partially_received'].includes(detail.status) && <Btn onClick={() => receive(detail)}>Receive goods</Btn>}
            {detail.receivedValue > 0 && <><Btn variant="ghost" onClick={() => invoice(detail)}>Record invoice</Btn><Btn variant="ghost" onClick={() => pay(detail)}>Pay supplier</Btn><Btn variant="ghost" onClick={() => returnGoods(detail)}>Return goods</Btn></>}
            {!detail.receipts.length && !['cancelled', 'received'].includes(detail.status) && <Btn variant="danger" onClick={() => act(() => apiFetch(`/purchasing/orders/${detail._id}/cancel`, { method: 'POST' }))}>Cancel PO</Btn>}
          </div>
          {(detail.invoices.length > 0 || detail.payments.length > 0) && (
            <div className="grid sm:grid-cols-2 gap-4 mt-5 text-xs">
              <div><p className="font-bold text-slate-300 mb-1">Invoices</p>{detail.invoices.map((i, k) => <p key={k} className="text-slate-400">{i.invoiceNumber} · {money(i.amount)}</p>)}</div>
              <div><p className="font-bold text-slate-300 mb-1">Payments</p>{detail.payments.map((p, k) => <p key={k} className="text-slate-400">{fmtDate(p.paidAt)} · {money(p.amount)} ({p.method})</p>)}</div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
};
