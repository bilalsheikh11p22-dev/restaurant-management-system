import React, { useState, useEffect } from 'react';
import {
  Layers,
  ShoppingBag,
  Bike,
  AlertCircle,
  CheckCircle2,
  XCircle,
  UserPlus,
  RefreshCw,
  Search,
  Filter, X } from 'lucide-react';
import { useSocket } from '../../context/SocketContext';

export const ManagerDashboard = () => {
  const { socket } = useSocket();
  const [orders, setOrders] = useState([]);
  const [unassignedDeliveries, setUnassignedDeliveries] = useState([]);
  const [eligibleRiders, setEligibleRiders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Manual Assign Modal state
  const [assignModalOrder, setAssignModalOrder] = useState(null);
  const [selectedRiderId, setSelectedRiderId] = useState('');
  const [assignReason, setAssignReason] = useState('Manual priority dispatch');

  const fetchData = () => {
    const token = localStorage.getItem('rms_token');
    const headers = { Authorization: `Bearer ${token}` };

    fetch(`/api/v1/orders${statusFilter ? `?status=${statusFilter}` : ''}`, { headers })
      .then(res => res.json())
      .then(data => {
        if (data.success) setOrders(data.orders);
      });

    fetch('/api/v1/manager/delivery/unassigned', { headers })
      .then(res => res.json())
      .then(data => {
        if (data.success) setUnassignedDeliveries(data.orders);
      });

    fetch('/api/v1/manager/delivery/eligible-riders', { headers })
      .then(res => res.json())
      .then(data => {
        if (data.success) setEligibleRiders(data.riders);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();

    if (socket) {
      socket.on('order:new', () => fetchData());
      socket.on('order:updated', () => fetchData());
      socket.on('delivery:assignment-required', () => fetchData());
      socket.on('delivery:assignment-updated', () => fetchData());
    }

    const interval = setInterval(fetchData, 6000);
    return () => clearInterval(interval);
  }, [statusFilter, socket]);

  const handleManualAssign = async (e) => {
    e.preventDefault();
    if (!selectedRiderId || !assignModalOrder) return;

    try {
      const res = await fetch(`/api/v1/manager/delivery/${assignModalOrder._id}/assign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('rms_token')}`
        },
        body: JSON.stringify({
          riderId: selectedRiderId,
          reason: assignReason
        })
      });

      const data = await res.json();
      if (data.success) {
        setAssignModalOrder(null);
        setSelectedRiderId('');
        fetchData();
      } else {
        alert(data.message || 'Failed to assign rider');
      }
    } catch (err) {
      alert(err.message);
    }
  };

  const handleCancelOrder = async (orderId) => {
    const reason = prompt('Please enter cancellation reason (stock will be cleanly restored):', 'Customer requested cancellation');
    if (!reason) return;

    try {
      const res = await fetch(`/api/v1/orders/${orderId}/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('rms_token')}`
        },
        body: JSON.stringify({ reason })
      });
      const data = await res.json();
      if (data.success) {
        fetchData();
      } else {
        alert(data.message);
      }
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Manager Operational Controls</h1>
          <p className="text-xs text-slate-400 mt-1">Live order dispatching, rider assignment, and floor oversight</p>
        </div>

        <button
          onClick={fetchData}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold flex items-center gap-2 border border-slate-700"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Stream
        </button>
      </div>

      {/* Unassigned Deliveries Alert Queue (SRS Section A4) */}
      {unassignedDeliveries.length > 0 && (
        <div className="bg-amber-500/10 border-2 border-amber-500/40 rounded-3xl p-6">
          <div className="flex items-center gap-2.5 mb-4">
            <AlertCircle className="w-5 h-5 text-amber-400 animate-pulse" />
            <h2 className="text-sm font-bold text-amber-300 uppercase tracking-wider">
              Deliveries Requiring Manual Rider Assignment ({unassignedDeliveries.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {unassignedDeliveries.map(ord => (
              <div key={ord._id} className="bg-slate-900/90 rounded-2xl p-4 border border-amber-500/30 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-white text-sm">{ord.orderNumber}</span>
                    <span className="text-xs font-bold text-amber-400">Rs. {ord.total}</span>
                  </div>
                  <p className="text-xs text-slate-300 font-semibold mt-1">{ord.customerName} ({ord.customerPhone})</p>
                  <p className="text-[11px] text-slate-400 line-clamp-1">{ord.deliveryAddress}</p>
                  <span className="text-[10px] text-amber-400/90 block mt-1 font-bold">Zone: {ord.deliveryArea}</span>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between">
                  <span className="text-[10px] text-slate-500">{ord.items.length} items</span>
                  <button
                    onClick={() => {
                      setAssignModalOrder(ord);
                      if (eligibleRiders.length > 0) setSelectedRiderId(eligibleRiders[0]._id);
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition-colors shadow"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Assign Rider
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Orders Stream */}
      <div className="bg-slate-850 rounded-3xl p-6 border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-brand-400" />
            Live Orders Stream ({orders.length})
          </h2>

          {/* Filter tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
            {['', 'submitted', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'delivered'].map(st => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl font-bold uppercase tracking-wider transition-colors shrink-0 ${
                  statusFilter === st
                    ? 'bg-brand-600 text-white shadow'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {st === '' ? 'All' : st.replace(/_/g, ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Orders Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/80 text-slate-400 uppercase font-bold text-[10px] tracking-wider border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Order #</th>
                <th className="py-3 px-4">Type / Source</th>
                <th className="py-3 px-4">Customer / Table</th>
                <th className="py-3 px-4">Items Summary</th>
                <th className="py-3 px-4">Total</th>
                <th className="py-3 px-4">Payment</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {orders.map(ord => (
                <tr key={ord._id} className="hover:bg-slate-800/50 transition-colors">
                  <td className="py-3 px-4 font-bold text-white whitespace-nowrap">{ord.orderNumber}</td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-800 text-slate-300">
                      {ord.orderSource} • {ord.orderType}
                    </span>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {ord.orderType === 'dine_in' ? (
                      <span className="font-bold text-brand-400">Table {ord.tableName || 'N/A'}</span>
                    ) : (
                      <span className="text-slate-300 font-medium">{ord.customerName}</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-slate-400 max-w-xs truncate">
                    {ord.items.map(i => `${i.qty}x ${i.name}`).join(', ')}
                  </td>
                  <td className="py-3 px-4 font-extrabold text-white whitespace-nowrap">Rs. {ord.total}</td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      ord.paymentStatus === 'paid' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
                    }`}>
                      {ord.paymentStatus} ({ord.paymentMethod})
                    </span>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                      ord.orderStatus === 'ready' || ord.orderStatus === 'delivered'
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-brand-500/20 text-brand-400 animate-pulse'
                    }`}>
                      {ord.orderStatus.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {ord.orderStatus !== 'cancelled' && ord.orderStatus !== 'delivered' && (
                      <button
                        onClick={() => handleCancelOrder(ord._id)}
                        className="text-[11px] font-semibold text-rose-400 hover:text-rose-300 hover:underline"
                      >
                        Void / Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual Rider Assignment Modal */}
      {assignModalOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-md w-full p-6 text-white space-y-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-bold text-sm">Assign Rider to {assignModalOrder.orderNumber}</h3>
              <button onClick={() => setAssignModalOrder(null)} className="text-slate-400 hover:text-white"><X className="h-5 w-5" /></button>
            </div>

            <form onSubmit={handleManualAssign} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-400 mb-1 font-bold">Select Active Rider</label>
                <select
                  value={selectedRiderId}
                  onChange={(e) => setSelectedRiderId(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-medium focus:outline-none"
                >
                  {eligibleRiders.map(r => (
                    <option key={r._id} value={r._id}>
                      {r.name} ({r.currentWorkload} active orders) - {r.onShift ? 'On Shift' : 'Off Shift'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-bold">Reason for Assignment</label>
                <input
                  type="text"
                  value={assignReason}
                  onChange={(e) => setAssignReason(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white focus:outline-none"
                  placeholder="e.g. Nearest rider or VIP customer expedited"
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setAssignModalOrder(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold"
                >
                  Confirm Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
