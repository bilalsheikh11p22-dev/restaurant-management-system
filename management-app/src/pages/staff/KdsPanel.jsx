import React, { useState, useEffect } from 'react';
import { ChefHat, Clock, CheckCircle2, AlertTriangle, Flame, ToggleLeft, ToggleRight } from 'lucide-react';
import { useSocket } from '../../context/SocketContext';

export const KdsPanel = () => {
  const { socket, playAlertChime } = useSocket();
  const [tickets, setTickets] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [activeTab, setActiveTab] = useState('active'); // active, unavailable

  const token = localStorage.getItem('rms_token');
  const headers = { Authorization: `Bearer ${token}` };

  const fetchTickets = () => {
    fetch('/api/v1/kitchen/tickets', { headers })
      .then(res => res.json())
      .then(data => {
        if (data.success) setTickets(data.tickets);
      });
  };

  const fetchMenuItems = () => {
    fetch('/api/v1/menu/items')
      .then(res => res.json())
      .then(data => {
        if (data.success) setMenuItems(data.items);
      });
  };

  useEffect(() => {
    fetchTickets();
    fetchMenuItems();

    if (socket) {
      socket.on('order:new', () => {
        playAlertChime('standard');
        fetchTickets();
      });
      socket.on('order:updated', () => fetchTickets());
    }

    const interval = setInterval(fetchTickets, 5000);
    return () => clearInterval(interval);
  }, [socket]);

  // Update item-level status
  const handleItemStatus = async (orderId, itemId, newStatus) => {
    try {
      const res = await fetch(`/api/v1/kitchen/orders/${orderId}/items/${itemId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (data.success) {
        fetchTickets();
      }
    } catch (err) {
      alert(err.message);
    }
  };

  // Mark complete ticket ready
  const handleMarkReady = async (orderId) => {
    try {
      const res = await fetch(`/api/v1/kitchen/orders/${orderId}/ready`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        playAlertChime('standard');
        fetchTickets();
      }
    } catch (err) {
      alert(err.message);
    }
  };

  // 86 / Toggle Sold Out
  const handleToggleAvailability = async (itemId) => {
    try {
      const res = await fetch(`/api/v1/menu/items/${itemId}/availability`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        fetchMenuItems();
      }
    } catch (err) {
      alert(err.message);
    }
  };

  // Calculate elapsed minutes
  const getElapsedMinutes = (dateStr) => {
    const elapsedMs = Date.now() - new Date(dateStr).getTime();
    return Math.floor(elapsedMs / 60000);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white flex items-center gap-2.5">
            <ChefHat className="w-6 h-6 text-brand-500" />
            Kitchen Display System (KDS)
          </h1>
          <p className="text-xs text-slate-400 mt-1">Real-time order tickets & preparation station</p>
        </div>

        <div className="flex bg-slate-800 p-1 rounded-xl text-xs font-bold border border-slate-700">
          <button
            onClick={() => setActiveTab('active')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'active' ? 'bg-brand-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Live Kitchen Queue ({tickets.length})
          </button>
          <button
            onClick={() => setActiveTab('unavailable')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'unavailable' ? 'bg-brand-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Manage 86 / Sold Out
          </button>
        </div>
      </div>

      {/* Tab 1: Live Tickets Board */}
      {activeTab === 'active' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {tickets.map(ticket => {
            const mins = getElapsedMinutes(ticket.createdAt);
            const isDelayed = mins >= 20;
            const isWarning = mins >= 10 && mins < 20;

            return (
              <div
                key={ticket._id}
                className={`rounded-3xl border flex flex-col justify-between overflow-hidden transition-all shadow-lg ${
                  isDelayed
                    ? 'bg-rose-950/40 border-rose-600/70'
                    : isWarning
                    ? 'bg-amber-950/30 border-amber-500/60'
                    : 'bg-slate-850 border-slate-800'
                }`}
              >
                {/* Ticket Header */}
                <div className="p-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="font-black text-white text-base block">{ticket.orderNumber}</span>
                    <span className="text-[11px] font-bold text-brand-400 uppercase">
                      {ticket.orderType === 'dine_in' ? `Table: ${ticket.tableName || 'N/A'}` : `${ticket.orderType} (${ticket.customerName || 'Online'})`}
                    </span>
                  </div>

                  <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold ${
                    isDelayed ? 'bg-rose-500/20 text-rose-400 animate-pulse' : isWarning ? 'bg-amber-500/20 text-amber-400' : 'bg-emerald-500/20 text-emerald-400'
                  }`}>
                    <Clock className="w-3.5 h-3.5" />
                    <span>{mins} mins</span>
                  </div>
                </div>

                {/* Items with item-level status */}
                <div className="p-4 space-y-3 flex-1 overflow-y-auto divide-y divide-slate-800 text-xs">
                  {ticket.items.map(item => {
                    const isItemReady = item.kitchenStatus === 'ready' || item.kitchenStatus === 'served';
                    const isItemPrep = item.kitchenStatus === 'preparing';

                    return (
                      <div key={item._id} className="pt-2.5 first:pt-0 flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-white text-sm">{item.qty}x</span>
                            <span className={`font-bold ${isItemReady ? 'line-through text-slate-500' : 'text-slate-100'}`}>
                              {item.name}
                            </span>
                          </div>

                          {item.variantName && (
                            <span className="text-[11px] text-brand-400 font-semibold block ml-6">
                              Size: {item.variantName}
                            </span>
                          )}

                          {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                            <span className="text-[11px] text-amber-300 block ml-6">
                              +{item.selectedModifiers.map(m => m.name).join(', ')}
                            </span>
                          )}

                          {item.notes && (
                            <span className="text-[11px] text-rose-300 font-semibold italic block ml-6">
                              Note: "{item.notes}"
                            </span>
                          )}
                        </div>

                        {/* Status Toggle Button */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => handleItemStatus(
                              ticket._id,
                              item._id,
                              isItemReady ? 'queued' : isItemPrep ? 'ready' : 'preparing'
                            )}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase transition-colors ${
                              isItemReady
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                                : isItemPrep
                                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 animate-pulse'
                                : 'bg-slate-800 text-slate-400 hover:text-white border border-slate-700'
                            }`}
                          >
                            {item.kitchenStatus || 'queued'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Footer Action */}
                <div className="p-4 bg-slate-900 border-t border-slate-800 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 font-medium">Source: {ticket.orderSource}</span>
                  <button
                    onClick={() => handleMarkReady(ticket._id)}
                    className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs uppercase tracking-wider shadow-md shadow-brand-500/20 flex items-center gap-1.5 transition-all"
                  >
                    <CheckCircle2 className="w-4 h-4" /> All Items Ready
                  </button>
                </div>
              </div>
            );
          })}

          {tickets.length === 0 && (
            <div className="col-span-full py-20 text-center bg-slate-850 rounded-3xl border border-slate-800">
              <ChefHat className="w-12 h-12 text-slate-600 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-300">Kitchen Queue is Empty!</h3>
              <p className="text-xs text-slate-500 mt-1">All incoming food tickets have been prepared and dispatched.</p>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: 86 / Sold-Out Management */}
      {activeTab === 'unavailable' && (
        <div className="bg-slate-850 rounded-3xl p-6 border border-slate-800 space-y-4">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider">
            Quick Toggle Menu Item Availability (86'd Items)
          </h2>
          <p className="text-xs text-slate-400">
            When kitchen runs out of ingredients for a dish, toggle it OFF here. It will immediately show as "Sold Out" on the customer website and QR table menus!
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-4">
            {menuItems.map(item => (
              <div
                key={item._id}
                className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between"
              >
                <div>
                  <h4 className="font-bold text-white text-xs">{item.name}</h4>
                  <span className="text-[11px] text-slate-400">Rs. {item.basePrice}</span>
                </div>

                <button
                  onClick={() => handleToggleAvailability(item._id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                    item.isAvailable
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {item.isAvailable ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                  <span>{item.isAvailable ? 'Available' : '86 / Sold Out'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
