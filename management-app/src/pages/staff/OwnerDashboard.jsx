import React, { useState, useEffect } from 'react';
import { QrCode as QrImage } from '../../components/QrCode';

// Address of the separate QR ordering website (set VITE_QR_URL in production, e.g. https://order.yourrestaurant.com)
import { QR_URL } from '../../lib/apiBase';
const QR_SITE_URL = QR_URL || 'http://localhost:3002';
import {
  TrendingUp,
  DollarSign,
  ShoppingBag,
  Users,
  QrCode,
  Printer,
  Plus,
  Layers,
  Percent,
  CheckCircle2,
  Calendar
} from 'lucide-react';

export const OwnerDashboard = () => {
  const [summary, setSummary] = useState(null);
  const [range, setRange] = useState('today');
  const [tables, setTables] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  // QR Print Modal
  const [showQrSheet, setShowQrSheet] = useState(false);

  const fetchReports = () => {
    fetch(`/api/v1/reports/summary?range=${range}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('rms_token')}` }
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) setSummary(data.summary);
      });
  };

  useEffect(() => {
    fetchReports();

    fetch('/api/v1/tables', {
      headers: { Authorization: `Bearer ${localStorage.getItem('rms_token')}` }
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) setTables(data.tables);
      });

    fetch('/api/v1/auth/users', {
      headers: { Authorization: `Bearer ${localStorage.getItem('rms_token')}` }
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) setUsers(data.users);
      })
      .finally(() => setLoading(false));
  }, [range]);

  return (
    <div className="space-y-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Owner & Super Admin Overview</h1>
          <p className="text-xs text-slate-400 mt-1">High-level financial KPIs, sales channels, QR tables & staff oversight</p>
        </div>

        <div className="flex items-center gap-3">
          {/* Time range picker */}
          <div className="flex bg-slate-800 p-1 rounded-xl border border-slate-700 text-xs font-semibold">
            {['today', 'week', 'month', 'all'].map(r => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-3 py-1 rounded-lg capitalize transition-colors ${
                  range === r ? 'bg-brand-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <button
            onClick={() => setShowQrSheet(true)}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 text-xs font-bold flex items-center gap-2 transition-colors"
          >
            <Printer className="w-4 h-4 text-brand-400" />
            Print Table QRs
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-slate-800/80 rounded-2xl p-5 border border-slate-700/80">
          <div className="flex items-center justify-between text-slate-400 mb-3">
            <span className="text-xs font-bold uppercase tracking-wider">Net Sales</span>
            <DollarSign className="w-5 h-5 text-emerald-400" />
          </div>
          <span className="text-2xl font-black text-white">
            Rs. {summary?.netSales?.toLocaleString() || 0}
          </span>
          <p className="text-[11px] text-emerald-400 font-semibold mt-1">Authorized Revenue</p>
        </div>

        <div className="bg-slate-800/80 rounded-2xl p-5 border border-slate-700/80">
          <div className="flex items-center justify-between text-slate-400 mb-3">
            <span className="text-xs font-bold uppercase tracking-wider">Total Orders</span>
            <ShoppingBag className="w-5 h-5 text-brand-400" />
          </div>
          <span className="text-2xl font-black text-white">
            {summary?.totalOrders || 0}
          </span>
          <p className="text-[11px] text-slate-400 mt-1">Across all 3 channels</p>
        </div>

        <div className="bg-slate-800/80 rounded-2xl p-5 border border-slate-700/80">
          <div className="flex items-center justify-between text-slate-400 mb-3">
            <span className="text-xs font-bold uppercase tracking-wider">Avg Order Value</span>
            <TrendingUp className="w-5 h-5 text-amber-400" />
          </div>
          <span className="text-2xl font-black text-white">
            Rs. {summary?.avgOrderValue?.toLocaleString() || 0}
          </span>
          <p className="text-[11px] text-slate-400 mt-1">Per transaction average</p>
        </div>

        <div className="bg-slate-800/80 rounded-2xl p-5 border border-slate-700/80">
          <div className="flex items-center justify-between text-slate-400 mb-3">
            <span className="text-xs font-bold uppercase tracking-wider">Tax & Delivery Fees</span>
            <Percent className="w-5 h-5 text-sky-400" />
          </div>
          <span className="text-2xl font-black text-white">
            Rs. {((summary?.totalTax || 0) + (summary?.totalDeliveryFees || 0)).toLocaleString()}
          </span>
          <p className="text-[11px] text-slate-400 mt-1">Tax: Rs. {summary?.totalTax || 0} | Fees: Rs. {summary?.totalDeliveryFees || 0}</p>
        </div>
      </div>

      {/* Sales Channels & Payment Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Sales by Source */}
        <div className="bg-slate-800/80 rounded-2xl p-6 border border-slate-700/80 space-y-4">
          <h3 className="font-bold text-white text-sm uppercase tracking-wider">Order Source Breakdown</h3>
          <div className="grid grid-cols-3 gap-4 text-center">
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-700">
              <span className="text-xs text-slate-400 block mb-1">POS (Cashier)</span>
              <span className="text-xl font-bold text-white">{summary?.sourceBreakdown?.pos || 0}</span>
              <span className="text-[10px] text-brand-400 block mt-1 font-semibold">Dine-in / Counter</span>
            </div>
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-700">
              <span className="text-xs text-slate-400 block mb-1">QR Self-Service</span>
              <span className="text-xl font-bold text-white">{summary?.sourceBreakdown?.qr || 0}</span>
              <span className="text-[10px] text-emerald-400 block mt-1 font-semibold">Table Scans</span>
            </div>
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-700">
              <span className="text-xs text-slate-400 block mb-1">Website Delivery</span>
              <span className="text-xl font-bold text-white">{summary?.sourceBreakdown?.website || 0}</span>
              <span className="text-[10px] text-sky-400 block mt-1 font-semibold">Home Online</span>
            </div>
          </div>
        </div>

        {/* Payment Methods */}
        <div className="bg-slate-800/80 rounded-2xl p-6 border border-slate-700/80 space-y-4">
          <h3 className="font-bold text-white text-sm uppercase tracking-wider">Payment Tenders Split</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-700">
              <span className="text-[11px] text-slate-400 block">Cash</span>
              <span className="text-sm font-bold text-white">Rs. {summary?.paymentBreakdown?.cash || 0}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-700">
              <span className="text-[11px] text-slate-400 block">Card</span>
              <span className="text-sm font-bold text-white">Rs. {summary?.paymentBreakdown?.card || 0}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-700">
              <span className="text-[11px] text-slate-400 block">COD</span>
              <span className="text-sm font-bold text-white">Rs. {summary?.paymentBreakdown?.cod || 0}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-700">
              <span className="text-[11px] text-slate-400 block">Digital</span>
              <span className="text-sm font-bold text-white">Rs. {summary?.paymentBreakdown?.digital || 0}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Popular Items & Staff Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Popular Items */}
        <div className="lg:col-span-6 bg-slate-800/80 rounded-2xl p-6 border border-slate-700/80 space-y-4">
          <h3 className="font-bold text-white text-sm uppercase tracking-wider">Top 5 Best-Selling Dishes</h3>
          <div className="divide-y divide-slate-700/60 text-xs">
            {summary?.popularItems?.map((it, idx) => (
              <div key={idx} className="py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-brand-500/20 text-brand-400 flex items-center justify-center font-bold text-[10px]">
                    {idx + 1}
                  </span>
                  <span className="font-bold text-white">{it.name}</span>
                </div>
                <div className="text-right">
                  <span className="font-bold text-white">{it.qty} sold</span>
                  <span className="text-[11px] text-slate-400 block">Rs. {it.revenue}</span>
                </div>
              </div>
            ))}
            {(!summary?.popularItems || summary?.popularItems.length === 0) && (
              <p className="text-slate-400 py-4 text-center">No sales recorded yet for this period.</p>
            )}
          </div>
        </div>

        {/* Staff Overview */}
        <div className="lg:col-span-6 bg-slate-800/80 rounded-2xl p-6 border border-slate-700/80 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-white text-sm uppercase tracking-wider">Active Staff Accounts</h3>
            <span className="text-xs text-brand-400 font-bold">{users.length} Registered</span>
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-slate-700/60 text-xs">
            {users.map(u => (
              <div key={u._id} className="py-2.5 flex items-center justify-between">
                <div>
                  <span className="font-bold text-white">{u.name}</span>
                  <span className="text-[11px] text-slate-400 block">{u.email}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-700 text-slate-300">
                    {u.role}
                  </span>
                  <span className={`w-2 h-2 rounded-full ${u.onShift ? 'bg-emerald-400' : 'bg-slate-500'}`} title={u.onShift ? 'On Shift' : 'Off Shift'}></span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* QR Codes Sheet Modal */}
      {showQrSheet && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-3xl w-full p-6 sm:p-8 text-white space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h3 className="text-lg font-bold">Printable Table QR Codes</h3>
                <p className="text-xs text-slate-400 mt-0.5">Place these QR codes on dining tables for contactless self-ordering</p>
              </div>
              <button
                onClick={() => setShowQrSheet(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white text-xs font-bold"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 max-h-[60vh] overflow-y-auto pr-2">
              {tables.map(tbl => (
                <div key={tbl._id} className="p-4 rounded-2xl bg-white text-slate-900 text-center space-y-2 shadow">
                  <span className="text-xs font-bold uppercase text-brand-600 block">Table {tbl.tableName}</span>
                  <div className="w-32 h-32 mx-auto bg-white rounded-xl flex items-center justify-center border border-slate-200 overflow-hidden">
                    <QrImage value={`${QR_SITE_URL}/table/${tbl.activeQrToken}`} size={124} />
                  </div>
                  <span className="text-[10px] text-slate-500 block">Area: {tbl.area} (Seats: {tbl.capacity})</span>
                  <a
                    href={`${QR_SITE_URL}/table/${tbl.activeQrToken}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-[11px] font-bold text-brand-600 hover:underline"
                  >
                    Open URL
                  </a>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-800 pt-4 flex justify-end">
              <button
                onClick={() => window.print()}
                className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs flex items-center gap-2"
              >
                <Printer className="w-4 h-4" /> Print Sheet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
