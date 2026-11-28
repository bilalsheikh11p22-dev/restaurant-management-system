import React, { useState, useEffect } from 'react';
import {
  Bike,
  MapPin,
  Phone,
  Navigation,
  CheckCircle2,
  XCircle,
  Clock,
  Banknote,
  ShieldCheck,
  ToggleLeft,
  ToggleRight
} from 'lucide-react';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';

export const RiderPanel = () => {
  const { user } = useAuth();
  const { socket, playAlertChime } = useSocket();

  const [activeOrders, setActiveOrders] = useState([]);
  const [completedOrders, setCompletedOrders] = useState([]);
  const [pendingOffers, setPendingOffers] = useState([]);
  const [cashInHand, setCashInHand] = useState(0);
  const [onShift, setOnShift] = useState(user?.onShift ?? true);
  const [deliveryNote, setDeliveryNote] = useState('');

  const token = localStorage.getItem('rms_token');
  const headers = { Authorization: `Bearer ${token}` };

  // The "my assignments" API belongs to rider accounts only (owner/manager get 403), so only riders load/poll it.
  const isRider = user?.role === 'rider';

  const fetchAssignments = () => {
    if (!isRider) return;
    fetch('/api/v1/delivery/my-assignments', { headers })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setActiveOrders(data.activeOrders || []);
          setCompletedOrders(data.completedOrders || []);
          setPendingOffers(data.pendingOffers || []);
          setCashInHand(data.cashInHand || 0);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (!isRider) return undefined;
    fetchAssignments();

    const onOffer = () => { playAlertChime('urgent'); fetchAssignments(); };
    const onStatus = () => fetchAssignments();
    if (socket) {
      socket.on('delivery:assignment-offered', onOffer);
      socket.on('delivery:status-updated', onStatus);
    }

    const interval = setInterval(fetchAssignments, 5000);
    return () => {
      clearInterval(interval);
      if (socket) { socket.off('delivery:assignment-offered', onOffer); socket.off('delivery:status-updated', onStatus); }
    };
  }, [socket, isRider]);

  // Accept or Reject offer
  const handleOfferResponse = async (assignmentId, accept) => {
    let reason = '';
    if (!accept) {
      reason = prompt('Reason for declining offer:', 'Vehicle issue or busy in traffic');
      if (!reason) return;
    }

    try {
      const res = await fetch(`/api/v1/delivery/assignments/${assignmentId}/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ accept, reason })
      });
      const data = await res.json();
      if (data.success) {
        fetchAssignments();
      } else {
        alert(data.message || 'Could not respond to this offer');
      }
    } catch (err) {
      alert(err.message);
    }
  };

  // Update order status: picked_up -> out_for_delivery -> delivered
  const handleUpdateStatus = async (orderId, newStatus) => {
    try {
      const order = activeOrders.find((o) => o._id === orderId);
      let collectedAmount;
      let otp;
      let failureReason;
      if (newStatus === 'delivered') {
        if (order?.paymentMethod === 'cod') {
          const entered = prompt(`Cash collected from customer (expected Rs. ${order.total}):`, String(order.total));
          if (entered === null) return;
          collectedAmount = Number(entered);
          if (Number.isNaN(collectedAmount) || collectedAmount < 0) { alert('Enter a valid cash amount'); return; }
        }
        if (order?.otpRequired) {
          otp = prompt('Enter the delivery OTP shown on the customer\'s phone:');
          if (!otp) return;
        }
      }
      if (newStatus === 'failed') {
        failureReason = prompt('Why could the delivery not be completed?', 'Customer unreachable');
        if (!failureReason) return;
      }
      const res = await fetch(`/api/v1/delivery/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          newStatus,
          proofOfDelivery: newStatus === 'delivered' ? { note: deliveryNote || 'Handed to customer' } : undefined,
          collectedAmount,
          otp,
          failureReason
        })
      });
      const data = await res.json();
      if (data.success) {
        setDeliveryNote('');
        fetchAssignments();
      } else {
        alert(data.message || 'Could not update delivery status');
      }
    } catch (err) {
      alert(err.message);
    }
  };

  const handleToggleShift = async () => {
    try {
      const res = await fetch(`/api/v1/auth/users/${user.id || user._id}/shift`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setOnShift(data.user.onShift);
      }
    } catch (err) {
      alert(err.message);
    }
  };

  if (!isRider) {
    return (
      <div className="max-w-xl mx-auto mt-10 rounded-3xl border border-gold-500/30 bg-slate-800/60 p-8 text-center shadow-soft">
        <Bike className="mx-auto mb-4 h-10 w-10 text-gold-400" />
        <h2 className="font-serif text-2xl font-semibold text-cream-50">Rider panel</h2>
        <p className="mt-3 text-sm text-slate-400">This screen shows the live delivery jobs of a signed-in rider, so it only loads for rider accounts. Owners and managers can assign and track deliveries from <strong className="text-slate-200">Manager Operations</strong> and <strong className="text-slate-200">Delivery Control</strong>.</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {cashInHand > 0 && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 text-amber-200 text-xs font-bold px-4 py-3">
          Cash in hand to hand over to the manager: Rs. {cashInHand}
        </div>
      )}

      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white flex items-center gap-2.5">
            <Bike className="w-6 h-6 text-brand-500" />
            Delivery Hero Dashboard
          </h1>
          <p className="text-xs text-slate-400 mt-1">Accept deliveries, GPS navigation & COD cash reconciliation</p>
        </div>

        <button
          onClick={handleToggleShift}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition-all ${
            onShift
              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
              : 'bg-rose-500/10 border-rose-500/40 text-rose-400'
          }`}
        >
          {onShift ? <ToggleRight className="w-5 h-5 text-emerald-400" /> : <ToggleLeft className="w-5 h-5 text-rose-400" />}
          <span>{onShift ? 'On Duty (Receiving Orders)' : 'Off Duty'}</span>
        </button>
      </div>

      {/* Pending Offers (Must Accept / Reject) */}
      {pendingOffers.length > 0 && (
        <div className="space-y-4">
          <span className="text-xs font-bold text-amber-400 uppercase tracking-wider block">
            Incoming Job Offers ({pendingOffers.length})
          </span>
          {pendingOffers.map(offer => (
            <div
              key={offer._id}
              className="p-6 rounded-3xl bg-amber-950/40 border-2 border-amber-500/60 shadow-xl shadow-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-pulse-ring"
            >
              <div>
                <span className="text-xs font-extrabold text-amber-400 uppercase tracking-widest block">
                  New Order Dispatched!
                </span>
                <h3 className="text-xl font-black text-white mt-0.5">{offer.orderId?.orderNumber}</h3>
                <p className="text-xs text-slate-300 font-semibold mt-1">
                  Deliver to: {offer.orderId?.deliveryAddress} ({offer.orderId?.deliveryArea})
                </p>
                <div className="flex items-center gap-3 mt-2 text-xs">
                  <span className="font-extrabold text-emerald-400">Total: Rs. {offer.orderId?.total}</span>
                  <span className="text-slate-400">• Pay via {offer.orderId?.paymentMethod.toUpperCase()}</span>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  onClick={() => handleOfferResponse(offer._id, false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-rose-400 font-bold text-xs uppercase"
                >
                  Decline
                </button>
                <button
                  onClick={() => handleOfferResponse(offer._id, true)}
                  className="px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-brand-500/30"
                >
                  Accept Order
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Active Orders Assigned to Rider */}
      <div className="space-y-4">
        <h2 className="text-sm font-bold text-white uppercase tracking-wider">
          Active Deliveries ({activeOrders.length})
        </h2>

        {activeOrders.map(ord => {
          const isAccepted = ord.deliveryStatus === 'accepted' || ord.deliveryStatus === 'assigned';
          const isPickedUp = ord.deliveryStatus === 'picked_up';
          const isOutForDelivery = ord.deliveryStatus === 'out_for_delivery';
          const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            `${ord.deliveryAddress}, ${ord.deliveryArea || ''}, Lahore`
          )}`;

          return (
            <div key={ord._id} className="bg-slate-850 rounded-3xl p-6 border border-slate-800 space-y-6">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
                <div>
                  <span className="text-xs font-bold text-brand-400 uppercase tracking-widest">Active Job</span>
                  <h3 className="text-xl font-extrabold text-white">{ord.orderNumber}</h3>
                </div>

                <div className="flex items-center gap-3">
                  <span className="px-3 py-1 rounded-full text-xs font-bold uppercase bg-brand-500/20 text-brand-400 animate-pulse">
                    {ord.deliveryStatus.replace(/_/g, ' ')}
                  </span>
                  <a
                    href={`tel:${ord.customerPhone}`}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5 text-brand-400" />
                    Call Customer
                  </a>
                </div>
              </div>

              {/* Delivery Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
                  <span className="text-slate-400 font-bold block uppercase text-[10px]">Customer Details</span>
                  <p className="font-extrabold text-white text-sm">{ord.customerName}</p>
                  <p className="text-slate-300 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-500" /> {ord.customerPhone}
                  </p>
                  <p className="text-slate-300 flex items-start gap-1.5 pt-1">
                    <MapPin className="w-3.5 h-3.5 text-brand-400 shrink-0 mt-0.5" />
                    <span>{ord.deliveryAddress} ({ord.deliveryArea})</span>
                  </p>
                  {ord.deliveryInstructions && (
                    <p className="text-[11px] text-amber-300 italic">"{ord.deliveryInstructions}"</p>
                  )}

                  {/* Google Maps External Navigation Button */}
                  <a
                    href={mapUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md transition-colors w-full justify-center"
                  >
                    <Navigation className="w-4 h-4" /> Open in Google Maps
                  </a>
                </div>

                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2 flex flex-col justify-between">
                  <div>
                    <span className="text-slate-400 font-bold block uppercase text-[10px]">Payment to Collect</span>
                    <div className="flex items-center gap-2 mt-1">
                      <Banknote className="w-5 h-5 text-emerald-400" />
                      <span className="text-2xl font-black text-white">Rs. {ord.total}</span>
                    </div>
                    <span className="text-[11px] font-bold text-amber-400 block mt-1">
                      Payment Mode: {ord.paymentMethod.toUpperCase()}
                      {ord.paymentMethod === 'cod' ? ' (Collect Cash on Handover)' : ' (Prepaid)'}
                    </span>
                  </div>

                  <div className="pt-3 border-t border-slate-800">
                    <span className="text-[10px] text-slate-400 block mb-1">Package Contents:</span>
                    <p className="text-[11px] text-slate-300">
                      {ord.items.map(i => `${i.qty}x ${i.name}`).join(', ')}
                    </p>
                  </div>
                </div>
              </div>

              {/* Status Transition Control Actions */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                {isAccepted && (
                  <button
                    onClick={() => handleUpdateStatus(ord._id, 'picked_up')}
                    className="w-full sm:w-auto px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-xs uppercase tracking-wider transition-all shadow-md"
                  >
                    1. Mark Picked Up from Kitchen
                  </button>
                )}

                {isPickedUp && (
                  <button
                    onClick={() => handleUpdateStatus(ord._id, 'out_for_delivery')}
                    className="w-full sm:w-auto px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs uppercase tracking-wider transition-all shadow-md"
                  >
                    2. Mark Out for Delivery (On the Bike)
                  </button>
                )}

                {(isPickedUp || isOutForDelivery) && (
                  <button
                    onClick={() => handleUpdateStatus(ord._id, 'failed')}
                    className="px-4 py-2 rounded-xl bg-rose-600/20 border border-rose-600/40 text-rose-300 font-bold text-[11px] uppercase tracking-wider"
                  >
                    Delivery Failed
                  </button>
                )}

                {isOutForDelivery && (
                  <div className="w-full flex flex-col sm:flex-row items-center gap-3">
                    <input
                      type="text"
                      value={deliveryNote}
                      onChange={(e) => setDeliveryNote(e.target.value)}
                      placeholder="Recipient Note (e.g. Received by brother Ali)"
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                    />
                    <button
                      onClick={() => handleUpdateStatus(ord._id, 'delivered')}
                      className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs uppercase tracking-wider transition-all shadow-md flex items-center justify-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4" /> 3. Mark Delivered (collect cash if COD)
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {activeOrders.length === 0 && pendingOffers.length === 0 && (
          <div className="bg-slate-850 rounded-3xl p-12 text-center border border-slate-800">
            <Bike className="w-10 h-10 text-slate-600 mx-auto mb-2" />
            <h4 className="text-sm font-bold text-slate-300">No active delivery assignments right now</h4>
            <p className="text-xs text-slate-500 mt-1">Keep your shift active to receive real-time dispatched orders.</p>
          </div>
        )}
      </div>

      {/* Delivery History */}
      <div className="bg-slate-850 rounded-3xl p-6 border border-slate-800 space-y-4">
        <h3 className="text-sm font-bold text-white uppercase tracking-wider">
          Completed Jobs History ({completedOrders.length})
        </h3>

        <div className="divide-y divide-slate-800 text-xs">
          {completedOrders.map(ord => (
            <div key={ord._id} className="py-3 flex items-center justify-between">
              <div>
                <span className="font-bold text-white">{ord.orderNumber}</span>
                <span className="text-[11px] text-slate-400 block">{ord.customerName} - {ord.deliveryArea}</span>
              </div>
              <div className="text-right">
                <span className="font-extrabold text-emerald-400">Rs. {ord.total}</span>
                <span className="text-[10px] text-slate-500 block">
                  Delivered on {new Date(ord.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>
          ))}
          {completedOrders.length === 0 && (
            <p className="text-slate-500 text-center py-4">No completed orders yet today.</p>
          )}
        </div>
      </div>
    </div>
  );
};
