import React, { useEffect, useState, useCallback } from 'react';
import { apiFetch, downloadFile } from '../../lib/apiBase';
import { Card, Stat, Btn, Badge, Tabs, PageHeader, Empty, Table, inputCls, money, fmtDate } from '../../components/ui';

const sevTone = { info: 'slate', warning: 'amber', critical: 'red' };

export const ReportsPanel = () => {
  const [tab, setTab] = useState('sales');
  const [range, setRange] = useState('week');
  const [summary, setSummary] = useState(null);
  const [delivery, setDelivery] = useState(null);
  const [inventory, setInventory] = useState(null);
  const [logs, setLogs] = useState([]);
  const [logFilter, setLogFilter] = useState({ action: '', actor: '', severity: '' });
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const days = { today: 1, week: 7, month: 30, year: 365 }[range];
      const [s, d, i] = await Promise.all([apiFetch(`/reports/summary?range=${range}`), apiFetch(`/manager/delivery/report?days=${days}`), apiFetch(`/inventory/report?days=${days}`)]);
      setSummary(s.summary); setDelivery(d.report); setInventory(i); setError('');
    } catch (e) { setError(e.message); }
  }, [range]);
  useEffect(() => { load(); }, [load]);

  const loadLogs = useCallback(async () => {
    try {
      const qs = new URLSearchParams(Object.entries(logFilter).filter(([, v]) => v)).toString();
      setLogs((await apiFetch(`/audit-logs?${qs}`)).logs);
    } catch (e) { setError(e.message); }
  }, [logFilter]);
  useEffect(() => { if (tab === 'audit') loadLogs(); }, [tab, loadLogs]);

  const exportCsv = (type) => downloadFile(`/reports/export?type=${type}&range=${range}`, `${type}-report-${range}.csv`).catch((e) => alert(e.message));
  const maxSales = summary ? Math.max(1, ...summary.daily.map((d) => d.sales)) : 1;

  return (
    <div>
      <PageHeader title="Reports & Audit" subtitle="Sales, payments, inventory, delivery and security audit trail">
        <select className={`${inputCls} w-36`} value={range} onChange={(e) => setRange(e.target.value)}>
          <option value="today">Today</option><option value="week">Last 7 days</option><option value="month">Last 30 days</option><option value="year">Last 12 months</option>
        </select>
      </PageHeader>
      {error && <p className="text-rose-400 text-xs mb-3">{error}</p>}
      <Tabs value={tab} onChange={setTab} tabs={[['sales', 'Sales & payments'], ['inventory', 'Inventory'], ['delivery', 'Delivery'], ['audit', 'Audit log'], ['export', 'Export (Excel/CSV)']]} />

      {tab === 'sales' && summary && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <Stat label="Net sales" value={money(summary.netSales)} tone="good" hint={`${summary.totalOrders} orders`} />
            <Stat label="Avg order value" value={money(summary.avgOrderValue)} />
            <Stat label="Refunds" value={money(summary.refunds)} tone="bad" />
            <Stat label="Expenses" value={money(summary.totalExpenses)} hint={`Est. profit ${money(summary.profitEstimate)}`} />
            <Stat label="Tax collected" value={money(summary.totalTax)} />
            <Stat label="Service charge" value={money(summary.totalServiceCharge)} />
            <Stat label="COD awaiting reconciliation" value={money(summary.codOutstanding.amount)} tone={summary.codOutstanding.amount ? 'warn' : 'default'} />
            <Stat label="Customer rating" value={summary.rating.count ? `${summary.rating.average} ★` : '-'} hint={`${summary.rating.count} reviews`} />
          </div>
          <div className="grid lg:grid-cols-3 gap-4">
            <Card title="Daily sales" className="lg:col-span-2">
              {summary.daily.length ? (
                <div className="flex items-end gap-1.5 h-40">
                  {summary.daily.map((d) => (
                    <div key={d.date} className="flex-1 flex flex-col items-center justify-end h-full" title={`${d.date}: ${money(d.sales)} (${d.orders} orders)`}>
                      <div className="w-full rounded-t bg-brand-500" style={{ height: `${(d.sales / maxSales) * 100}%` }} />
                      <span className="text-[9px] text-slate-500 mt-1">{d.date.slice(5)}</span>
                    </div>
                  ))}
                </div>
              ) : <Empty>No sales in this period.</Empty>}
            </Card>
            <Card title="Tender breakdown (net of refunds)">
              {Object.entries(summary.paymentBreakdown).map(([k, v]) => <p key={k} className="flex justify-between text-xs py-1.5 text-slate-300 capitalize"><span>{k}</span><strong className="text-white">{money(v)}</strong></p>)}
              <hr className="border-slate-700 my-2" />
              {Object.entries(summary.sourceBreakdown).map(([k, v]) => <p key={k} className="flex justify-between text-xs py-1 text-slate-400 uppercase"><span>{k} orders</span><strong className="text-white">{v}</strong></p>)}
            </Card>
            <Card title="Top selling items" className="lg:col-span-3">
              {summary.popularItems.length ? summary.popularItems.map((i) => <p key={i.name} className="flex justify-between text-xs py-1.5 text-slate-200"><span>{i.name}</span><span>{i.qty} sold · <strong>{money(i.revenue)}</strong></span></p>) : <Empty>No items sold.</Empty>}
            </Card>
          </div>
        </>
      )}

      {tab === 'inventory' && inventory && (
        <Card title={`Stock movement (${range}) · ${inventory.lowStockCount} item(s) low`}>
          {inventory.rows.length ? (
            <Table head={['Ingredient', 'On hand', 'Purchased', 'Consumed', 'Wasted', 'Adjusted', 'Wastage value']}>
              {inventory.rows.map((r) => <tr key={r.name} className="text-slate-200"><td className="py-2 pr-4 font-bold">{r.name}</td><td className={`pr-4 ${r.onHand < 0 ? 'text-rose-400 font-bold' : ''}`}>{r.onHand} {r.unit}</td><td className="pr-4">{r.purchased}</td><td className="pr-4">{r.consumed}</td><td className="pr-4">{r.wasted}</td><td className="pr-4">{r.adjusted}</td><td>{money(r.wastageValue)}</td></tr>)}
            </Table>
          ) : <Empty>No stock movements in this period.</Empty>}
        </Card>
      )}

      {tab === 'delivery' && delivery && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <Stat label="Completed deliveries" value={delivery.completed} tone="good" hint={`of ${delivery.totalDeliveryOrders} delivery orders`} />
            <Stat label="Failed attempts" value={delivery.failedAttempts} tone={delivery.failedAttempts ? 'bad' : 'default'} />
            <Stat label="Cancellations" value={delivery.cancellations} />
            <Stat label="Avg delivery time" value={`${delivery.avgDeliveryMinutes} min`} />
            <Stat label="On-time rate" value={`${delivery.onTimeRatePercent}%`} tone="good" />
            <Stat label="Avg rider response" value={`${delivery.avgAssignmentResponseSeconds}s`} />
            <Stat label="Offer timeouts / rejections" value={`${delivery.timeouts} / ${delivery.rejections}`} tone="warn" />
            <Stat label="Auto vs manual" value={`${delivery.autoAssigned} / ${delivery.manualAssigned}`} />
          </div>
          <Card title="Rider-wise deliveries">
            {delivery.riders.length ? (
              <Table head={['Rider', 'Delivered', 'Failed', 'COD collected']}>
                {delivery.riders.map((r) => <tr key={r.name} className="text-slate-200"><td className="py-2 pr-4 font-bold">{r.name}</td><td className="pr-4">{r.delivered}</td><td className="pr-4">{r.failed}</td><td>{money(r.cod)}</td></tr>)}
              </Table>
            ) : <Empty>No deliveries in this period.</Empty>}
          </Card>
        </>
      )}

      {tab === 'audit' && (
        <Card title="Audit log">
          <div className="grid grid-cols-3 gap-2 mb-4">
            <input className={inputCls} placeholder="Action (e.g. REFUND)" value={logFilter.action} onChange={(e) => setLogFilter({ ...logFilter, action: e.target.value })} />
            <input className={inputCls} placeholder="Person" value={logFilter.actor} onChange={(e) => setLogFilter({ ...logFilter, actor: e.target.value })} />
            <select className={inputCls} value={logFilter.severity} onChange={(e) => setLogFilter({ ...logFilter, severity: e.target.value })}><option value="">Any severity</option><option value="info">Info</option><option value="warning">Warning</option><option value="critical">Critical</option></select>
          </div>
          {logs.length === 0 ? <Empty>No entries.</Empty> : (
            <Table head={['Time', 'Who', 'Action', 'Entity', 'IP', 'Details']}>
              {logs.map((l) => (
                <tr key={l._id} className="text-slate-300 align-top">
                  <td className="py-2 pr-4 whitespace-nowrap text-slate-500">{fmtDate(l.createdAt)}</td><td className="pr-4 whitespace-nowrap">{l.actorName} <span className="text-slate-500">({l.actorRole})</span></td>
                  <td className="pr-4"><Badge tone={sevTone[l.severity]}>{l.action}</Badge></td><td className="pr-4">{l.entityType}</td><td className="pr-4 text-slate-500">{l.ip}</td>
                  <td className="text-slate-400 max-w-xs truncate" title={JSON.stringify(l.details)}>{l.details ? JSON.stringify(l.details) : ''}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}

      {tab === 'export' && (
        <Card title={`Download reports (${range}) - opens in Excel`}>
          <div className="flex flex-wrap gap-2">
            {[['sales', 'Sales / orders'], ['payments', 'Payments & refunds'], ['inventory', 'Inventory valuation'], ['delivery', 'Delivery assignments'], ['reviews', 'Customer reviews']].map(([k, l]) => <Btn key={k} variant="ghost" onClick={() => exportCsv(k)}>⬇ {l}</Btn>)}
          </div>
        </Card>
      )}
    </div>
  );
};
