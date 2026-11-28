import React, { useState, useEffect } from 'react';
import {
  ConciergeBell,
  Utensils,
  Bell,
  Droplets,
  Receipt,
  CheckCircle2,
  Clock,
  Sparkles,
  AlertCircle
} from 'lucide-react';
import { useSocket } from '../../context/SocketContext';

export const WaiterPanel = () => {
  const { socket, playAlertChime } = useSocket();
  const [tables, setTables] = useState([]);
  const [requests, setRequests] = useState([]);
  const [readyOrders, setReadyOrders] = useState([]);

  const token = localStorage.getItem('rms_token');
  const headers = { Authorization: `Bearer ${token}` };

  const fetchData = () => {
    fetch('/api/v1/tables', { headers })
      .then(res => res.json())
      .then(data => {
        if (data.success) setTables(data.tables);
      });

    fetch('/api/v1/service-requests', { headers })
      .then(res => res.json())
      .then(data => {
        if (data.success) setRequests(data.requests);
      });

    fetch('/api/v1/orders?status=ready&orderType=dine_in', { headers })
      .then(res => res.json())
      .then(data => {
        if (data.success) setReadyOrders(data.orders);
      });
  };

  useEffect(() => {
    fetchData();

    if (socket) {
      socket.on('service-request:new', () => {
        playAlertChime('urgent');
        fetchData();
      });
      socket.on('kitchen:ready', () => {
        playAlertChime('standard');
        fetchData();
      });
      socket.on('service-request:updated', () => fetchData());
      socket.on('table:status', () => fetchData());
    }

    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, [socket]);

  // Handle request lifecycle: accepted -> completed
  const handleRequestStatus = async (requestId, newStatus) => {
    try {
      const res = await fetch(`/api/v1/service-requests/${requestId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (data.success) {
        fetchData();
      }
    } catch (err) {
      alert(err.message);
    }
  };

  // Mark food as served to table
  const handleMarkServed = async (orderId) => {
    try {
      const res = await fetch(`/api/v1/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ orderStatus: 'served' })
      });
      const data = await res.json();
      if (data.success) {
        fetchData();
      }
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <div>
        <h1 className="text-2xl font-extrabold text-white flex items-center gap-2.5">
          <ConciergeBell className="w-6 h-6 text-brand-500" />
          Waiter Floor Service Station
        </h1>
        <p className="text-xs text-slate-400 mt-1">Real-time table calls, guest requests & food runner queue</p>
      </div>

      {/* Food Ready to Serve Alert Queue (from Kitchen) */}
      {readyOrders.length > 0 && (
        <div className="bg-emerald-500/10 border-2 border-emerald-500/40 rounded-3xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="w-5 h-5 text-emerald-400 animate-bounce" />
            <h2 className="text-sm font-bold text-emerald-300 uppercase tracking-wider">
              Ready Food to Serve ({readyOrders.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {readyOrders.map(ord => (
              <div key={ord._id} className="p-4 rounded-2xl bg-slate-900 border border-emerald-500/30 flex items-center justify-between">
                <div>
                  <span className="text-sm font-black text-white">Table {ord.tableName || 'N/A'}</span>
                  <span className="text-xs text-brand-400 block font-semibold">{ord.orderNumber}</span>
                  <p className="text-[11px] text-slate-400 mt-1 truncate max-w-[200px]">
                    {ord.items.map(i => `${i.qty}x ${i.name}`).join(', ')}
                  </p>
                </div>

                <button
                  onClick={() => handleMarkServed(ord._id)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs uppercase tracking-wider shadow transition-colors"
                >
                  Mark Served
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Guest Table Service Requests */}
      <div className="bg-slate-850 rounded-3xl p-6 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Bell className="w-4 h-4 text-amber-400" />
            Live Guest Table Calls ({requests.length})
          </h2>
          <span className="text-xs text-slate-400">Click to accept or mark completed</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {requests.map(req => {
            const isNew = req.status === 'new';
            const isAccepted = req.status === 'accepted';
            return (
              <div
                key={req._id}
                className={`p-5 rounded-2xl border flex flex-col justify-between transition-all ${
                  isNew
                    ? 'bg-amber-950/30 border-amber-500/60 shadow-lg shadow-amber-500/10'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-base font-extrabold text-white">
                      Table {req.tableId?.tableName || 'N/A'}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      isNew ? 'bg-amber-500/20 text-amber-400 animate-pulse' : 'bg-sky-500/20 text-sky-400'
                    }`}>
                      {req.status}
                    </span>
                  </div>

                  <div className="mt-2 text-xs font-bold text-brand-400 flex items-center gap-1.5 uppercase">
                    {req.requestType === 'need_waiter' && <Bell className="w-3.5 h-3.5" />}
                    {req.requestType === 'need_water' && <Droplets className="w-3.5 h-3.5" />}
                    {req.requestType === 'need_cutlery' && <Utensils className="w-3.5 h-3.5" />}
                    {req.requestType === 'request_bill' && <Receipt className="w-3.5 h-3.5" />}
                    <span>{req.requestType.replace('_', ' ')}</span>
                  </div>

                  {req.note && (
                    <p className="text-xs text-slate-300 mt-2 p-2 rounded-lg bg-slate-950/60 border border-slate-800">
                      "{req.note}"
                    </p>
                  )}
                </div>

                <div className="mt-5 pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                  {isNew ? (
                    <button
                      onClick={() => handleRequestStatus(req._id, 'accepted')}
                      className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold uppercase tracking-wider transition-colors"
                    >
                      Accept Task
                    </button>
                  ) : (
                    <button
                      onClick={() => handleRequestStatus(req._id, 'completed')}
                      className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Mark Completed
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {requests.length === 0 && (
            <div className="col-span-full py-12 text-center text-slate-500 text-xs">
              No pending waiter service requests from dining tables.
            </div>
          )}
        </div>
      </div>

      {/* Dining Floor Tables Status */}
      <div className="bg-slate-850 rounded-3xl p-6 border border-slate-800 space-y-4">
        <h2 className="text-sm font-bold text-white uppercase tracking-wider">
          Dining Floor Tables Status
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {tables.map(tbl => {
            const isOccupied = tbl.status === 'occupied';
            const isNeedsClean = tbl.status === 'needs_cleaning';

            return (
              <div
                key={tbl._id}
                className={`p-4 rounded-2xl border text-center space-y-2 ${
                  isOccupied
                    ? 'bg-amber-500/10 border-amber-500/40 text-amber-300'
                    : isNeedsClean
                    ? 'bg-rose-500/10 border-rose-500/40 text-rose-300'
                    : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
              >
                <span className="text-base font-black text-white block">{tbl.tableName}</span>
                <span className="text-[10px] uppercase font-bold block">
                  {tbl.status.replace('_', ' ')}
                </span>
                <span className="text-[10px] text-slate-500 block">{tbl.area}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
