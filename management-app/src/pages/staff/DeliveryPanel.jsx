import React, { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '../../lib/apiBase';
import { useSocket } from '../../context/SocketContext';
import { Card, Stat, Btn, Badge, Modal, Tabs, PageHeader, Empty, Table, Field, inputCls, money, fmtDate } from '../../components/ui';

const dTone = { unassigned: 'red', assigned: 'amber', accepted: 'blue', picked_up: 'blue', out_for_delivery: 'blue', delivered: 'green', failed: 'red', returned: 'red' };
const aTone = { offered: 'amber', assigned: 'amber', accepted: 'blue', rejected: 'red', timed_out: 'red', reassigned: 'slate', cancelled: 'slate', delivered: 'green', failed: 'red', picked_up: 'blue', out_for_delivery: 'blue' };

export const DeliveryPanel = () => {
  const { socket } = useSocket();
  const [tab, setTab] = useState('live');
  const [live, setLive] = useState([]);
  const [queue, setQueue] = useState([]);
  const [riders, setRiders] = useState([]);
  const [history, setHistory] = useState([]);
  const [assign, setAssign] = useState(null);
  const [audit, setAudit] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [o, q, r, h] = await Promise.all([apiFetch('/orders?orderType=delivery'), apiFetch('/manager/delivery/unassigned'), apiFetch('/manager/delivery/eligible-riders'), apiFetch('/manager/delivery/history')]);
      setLive(o.orders.filter((x) => !['delivered', 'completed', 'cancelled'].includes(x.orderStatus) && !['delivered', 'failed', 'returned'].includes(x.deliveryStatus)));
      setQueue(q.orders); setRiders(r.riders); setHistory(h.orders); setError('');
    } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);
  useEffect(() => {
    if (!socket) return undefined;
    const evs = ['delivery:assignment-required', 'delivery:assignment-updated', 'delivery:assignment-accepted', 'delivery:assignment-rejected', 'delivery:status-updated', 'order:new', 'order:updated'];
    evs.forEach((e) => socket.on(e, load));
    return () => evs.forEach((e) => socket.off(e, load));
  }, [socket, load]);

  const submitAssign = async () => {
    try { await apiFetch(`/manager/delivery/${assign.order._id}/assign`, { method: 'POST', body: { riderId: assign.riderId, reason: assign.reason } }); setAssign(null); load(); }
    catch (e) { alert(e.message); }
  };
  const openAudit = async (o) => { try { setAudit({ order: o, rows: (await apiFetch(`/manager/delivery/${o._id}/assignments`)).history }); } catch (e) { alert(e.message); } };
  const canReassign = (o) => o.orderType === 'delivery' && !['picked_up', 'out_for_delivery'].includes(o.deliveryStatus);

  const OrderTable = ({ rows, actions }) => (
    rows.length === 0 ? <Empty>Nothing here.</Empty> : (
      <Table head={['Order', 'Customer', 'Area', 'Total', 'Payment', 'Kitchen', 'Delivery', 'Rider', '']}>
        {rows.map((o) => (
          <tr key={o._id} className="text-slate-200 align-top">
            <td className="py-2.5 pr-4 font-bold whitespace-nowrap">{o.orderNumber}<span className="block text-[10px] font-normal text-slate-500">{fmtDate(o.createdAt)}</span></td>
            <td className="pr-4">{o.customerName}<span className="block text-[10px] text-slate-500">{o.customerPhone}</span></td>
            <td className="pr-4">{o.deliveryArea}</td><td className="pr-4">{money(o.total)}</td>
            <td className="pr-4 uppercase">{o.paymentMethod}<span className="block text-[10px] normal-case text-slate-500">{String(o.paymentStatus).replace('_', ' ')}</span></td>
            <td className="pr-4 capitalize">{o.orderStatus.replace('_', ' ')}</td>
            <td className="pr-4"><Badge tone={dTone[o.deliveryStatus]}>{o.deliveryStatus.replace('_', ' ')}</Badge></td>
            <td className="pr-4">{o.assignedRiderId?.name || '-'}</td>
            <td className="flex flex-wrap gap-1.5 py-2">{actions(o)}</td>
          </tr>
        ))}
      </Table>
    )
  );

  const onShift = riders.filter((r) => r.onShift).length;

  return (
    <div>
      <PageHeader title="Delivery Control" subtitle="Live deliveries, unassigned queue, riders and branch-wide history"><Btn variant="ghost" onClick={load}>Refresh</Btn></PageHeader>
      {error && <p className="text-rose-400 text-xs mb-3">{error}</p>}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <Stat label="Active deliveries" value={live.length} />
        <Stat label="Needs a rider" value={queue.length} tone={queue.length ? 'bad' : 'good'} />
        <Stat label="Riders on shift" value={`${onShift}/${riders.length}`} tone={onShift ? 'good' : 'warn'} />
        <Stat label="Delivered (history)" value={history.filter((h) => h.deliveryStatus === 'delivered').length} />
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[['live', 'Live deliveries'], ['queue', `Unassigned queue (${queue.length})`], ['riders', 'Riders'], ['history', 'History']]} />

      {tab === 'live' && <Card><OrderTable rows={live} actions={(o) => <>{canReassign(o) && <Btn variant="ghost" onClick={() => setAssign({ order: o, riderId: '', reason: '' })}>{o.assignedRiderId ? 'Reassign' : 'Assign'}</Btn>}<Btn variant="ghost" onClick={() => openAudit(o)}>History</Btn></>} /></Card>}
      {tab === 'queue' && <Card title="These orders have no rider - assign one manually"><OrderTable rows={queue} actions={(o) => <><Btn onClick={() => setAssign({ order: o, riderId: '', reason: '' })}>Assign rider</Btn><Btn variant="ghost" onClick={() => openAudit(o)}>History</Btn></>} /></Card>}
      {tab === 'history' && <Card><OrderTable rows={history} actions={(o) => <Btn variant="ghost" onClick={() => openAudit(o)}>Audit</Btn>} /></Card>}

      {tab === 'riders' && (
        <Card>
          {riders.length === 0 ? <Empty>No riders. Add rider accounts under Staff & Shifts.</Empty> : (
            <Table head={['Rider', 'Phone', 'Shift', 'Active jobs', 'Zones', 'Can take work']}>
              {riders.map((r) => (
                <tr key={r._id} className="text-slate-200">
                  <td className="py-2.5 pr-4 font-bold">{r.name}</td><td className="pr-4">{r.phone}</td>
                  <td className="pr-4"><Badge tone={r.onShift ? 'green' : 'slate'}>{r.onShift ? 'on shift' : 'off shift'}</Badge></td>
                  <td className="pr-4">{r.currentWorkload} / {r.capacity}</td><td className="pr-4">{r.serviceZones?.length ? r.serviceZones.join(', ') : 'All zones'}</td>
                  <td><Badge tone={r.eligible ? 'green' : 'red'}>{r.eligible ? 'yes' : 'no'}</Badge></td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}

      {assign && (
        <Modal title={`${assign.order.assignedRiderId ? 'Reassign' : 'Assign'} ${assign.order.orderNumber}`} onClose={() => setAssign(null)}>
          <div className="space-y-3">
            <Field label="Rider"><select className={inputCls} value={assign.riderId} onChange={(e) => setAssign({ ...assign, riderId: e.target.value })}>
              <option value="">Choose a rider…</option>
              {riders.map((r) => <option key={r._id} value={r._id} disabled={!r.eligible}>{r.name} - {r.onShift ? `${r.currentWorkload}/${r.capacity} jobs` : 'off shift'}{!r.eligible ? ' (unavailable)' : ''}</option>)}
            </select></Field>
            <Field label={assign.order.assignedRiderId ? 'Reason for reassigning *' : 'Note (optional)'}><input className={inputCls} value={assign.reason} onChange={(e) => setAssign({ ...assign, reason: e.target.value })} placeholder="e.g. Rider unreachable" /></Field>
            <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setAssign(null)}>Cancel</Btn><Btn onClick={submitAssign} disabled={!assign.riderId || (assign.order.assignedRiderId && !assign.reason.trim())}>Confirm</Btn></div>
          </div>
        </Modal>
      )}

      {audit && (
        <Modal title={`Assignment history · ${audit.order.orderNumber}`} onClose={() => setAudit(null)} wide>
          {audit.rows.length === 0 ? <Empty>No assignments recorded yet.</Empty> : (
            <Table head={['#', 'Rider', 'Method', 'Status', 'Offered', 'Response', 'Note']}>
              {audit.rows.map((a) => (
                <tr key={a._id} className="text-slate-200"><td className="py-2 pr-4">{a.attemptNumber}</td><td className="pr-4">{a.riderId?.name}</td><td className="pr-4">{a.assignmentMethod}</td><td className="pr-4"><Badge tone={aTone[a.status]}>{a.status.replace('_', ' ')}</Badge></td><td className="pr-4">{fmtDate(a.offeredAt || a.createdAt)}</td><td className="pr-4">{a.responseSeconds != null ? `${a.responseSeconds}s` : '-'}</td><td>{a.rejectionReason || a.reassignmentReason || a.failureReason || ''}</td></tr>
              ))}
            </Table>
          )}
        </Modal>
      )}
    </div>
  );
};
