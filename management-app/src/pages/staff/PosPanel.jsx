import React, { useState, useEffect } from 'react';
import {
  Receipt,
  Utensils,
  Bike,
  Package,
  Plus,
  Minus,
  Trash2,
  Printer,
  CreditCard,
  Banknote,
  Search,
  CheckCircle2,
  Lock,
  Unlock,
  AlertCircle, Divide } from 'lucide-react';
import { ItemCustomizerModal } from '../../components/ItemCustomizerModal';
import { downloadFile, apiFetch } from '../../lib/apiBase';
import { BillSlip } from '../../components/BillSlip';
import { useSocket } from '../../context/SocketContext';

export const PosPanel = () => {
  const [orderType, setOrderType] = useState('dine_in'); // dine_in, takeaway, delivery
  const [tables, setTables] = useState([]);
  const [selectedTable, setSelectedTable] = useState(null);
  const [categories, setCategories] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [activeCategory, setActiveCategory] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // POS Cart
  const [cart, setCart] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [discountAmount, setDiscountAmount] = useState(0);

  // Delivery details (if orderType === delivery)
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryArea, setDeliveryArea] = useState('DHA Phase 1-5');

  // Payment Modal & Split Pay
  const [showPayModal, setShowPayModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [cashTendered, setCashTendered] = useState('');
  const [splitCard, setSplitCard] = useState('');
  const [closingReason, setClosingReason] = useState('');
  const [receiptData, setReceiptData] = useState(null);
  const [restaurant, setRestaurant] = useState(null);

  useEffect(() => {
    fetch('/api/v1/settings').then((r) => r.json()).then((d) => d.success && setRestaurant(d.settings)).catch(() => {});
  }, []);
  const [recentPaidOrder, setRecentPaidOrder] = useState(null);

  // Cashier Shift
  const [activeShift, setActiveShift] = useState(null);
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [openingCashInput, setOpeningCashInput] = useState('');
  const [countedCashInput, setCountedCashInput] = useState('');

  // ---- Dine-in QR guests who chose to pay CASH: their bill lands here, auto-filled ----
  const { socket } = useSocket() || {};
  const [cashRequests, setCashRequests] = useState([]);
  const [billModal, setBillModal] = useState(null);      // slip being collected
  const [billMethod, setBillMethod] = useState('cash');
  const [billTendered, setBillTendered] = useState('');
  const [billBusy, setBillBusy] = useState(false);
  const [billError, setBillError] = useState('');
  const [paidSlip, setPaidSlip] = useState(null);        // final slip with the PAYMENT SUCCESS watermark

  const loadCashRequests = () => apiFetch('/table-sessions/cash-requests').then((d) => setCashRequests(d.requests || [])).catch(() => {});
  useEffect(() => {
    loadCashRequests();
    const poll = setInterval(loadCashRequests, 20000);
    return () => clearInterval(poll);
  }, []);
  useEffect(() => {
    if (!socket) return undefined;
    ['bill:cash-request', 'bill:paid', 'order:updated', 'table:status'].forEach((ev) => socket.on(ev, loadCashRequests));
    return () => ['bill:cash-request', 'bill:paid', 'order:updated', 'table:status'].forEach((ev) => socket.off(ev, loadCashRequests));
  }, [socket]);

  const openBill = (slip) => { setBillModal(slip); setBillMethod('cash'); setBillTendered(String(slip.due)); setBillError(''); };
  const collectBill = async () => {
    setBillBusy(true); setBillError('');
    try {
      const d = await apiFetch(`/table-sessions/${billModal.sessionId}/collect`, { method: 'POST', body: { method: billMethod, tendered: Number(billTendered || billModal.due) } });
      setBillModal(null); setPaidSlip(d.slip); loadCashRequests(); loadData();
    } catch (e) { setBillError(e.message); } finally { setBillBusy(false); }
  };
  const printSlip = () => { document.body.classList.add('printing-slip'); window.print(); setTimeout(() => document.body.classList.remove('printing-slip'), 500); };

  const token = localStorage.getItem('rms_token');
  const headers = { Authorization: `Bearer ${token}` };

  const loadData = () => {
    fetch('/api/v1/tables', { headers })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setTables(data.tables);
          if (data.tables.length > 0 && !selectedTable) setSelectedTable(data.tables[0]);
        }
      });

    fetch('/api/v1/menu/categories')
      .then(res => res.json())
      .then(data => {
        if (data.success) setCategories(data.categories);
      });

    fetch('/api/v1/menu/items')
      .then(res => res.json())
      .then(data => {
        if (data.success) setMenuItems(data.items);
      });

    fetch('/api/v1/shifts/active', { headers })
      .then(res => res.json())
      .then(data => {
        if (data.success) setActiveShift(data.shift);
      });
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddToCart = (item, variant, modifiers, notes, qty) => {
    const basePrice = variant ? variant.price : item.basePrice;
    const modTotal = modifiers.reduce((sum, m) => sum + (m.price || 0), 0);
    const unitPrice = basePrice + modTotal;

    setCart(prev => [
      ...prev,
      {
        menuItemId: item._id,
        name: item.name,
        price: basePrice,
        variantName: variant?.name || '',
        variantPrice: variant?.price || 0,
        selectedModifiers: modifiers || [],
        notes,
        qty,
        unitPrice,
        itemTotal: unitPrice * qty
      }
    ]);
  };

  const removeFromCart = (index) => {
    setCart(prev => prev.filter((_, i) => i !== index));
  };

  // Calculations
  const subtotal = cart.reduce((sum, i) => sum + i.itemTotal, 0);
  const discount = Math.min(Number(discountAmount || 0), subtotal);
  // Preview only - the server recalculates every figure (same formulas) and returns the authoritative total.
  const tax = Math.round((subtotal * (restaurant?.taxPercent ?? 5)) / 100);
  const serviceCharge = orderType === 'dine_in' ? Math.round((subtotal * (restaurant?.serviceChargePercent ?? 2)) / 100) : 0;
  const zoneFee = restaurant?.zones?.find((z) => z.name === deliveryArea)?.fee;
  const deliveryFee = orderType === 'delivery' ? (zoneFee ?? restaurant?.defaultDeliveryFee ?? 150) : 0;
  const total = Math.max(0, subtotal - discount + tax + serviceCharge + deliveryFee);

  const changeDue = Math.max(0, Number(cashTendered || 0) - total);

  // Submit POS Order
  const handleCheckoutAndPay = async () => {
    if (cart.length === 0) return;
    if (orderType === 'dine_in' && !selectedTable) {
      alert('Please select a table for dine-in');
      return;
    }

    try {
      const payload = {
        orderType,
        tableId: orderType === 'dine_in' ? selectedTable?._id : undefined,
        customerName: orderType !== 'dine_in' ? customerName || 'Walk-in Guest' : undefined,
        customerPhone: orderType !== 'dine_in' ? customerPhone : undefined,
        deliveryAddress: orderType === 'delivery' ? deliveryAddress : undefined,
        deliveryArea: orderType === 'delivery' ? deliveryArea : undefined,
        paymentMethod: paymentMethod === 'split' ? 'cash' : paymentMethod,
        discountAmount: discount,
        items: cart
      };

      const res = await fetch('/api/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error creating order');
      const created = data.order;

      // Order totals are decided by the server. Take payment against the SERVER total.
      if (paymentMethod !== 'cod') {
        const serverTotal = created.total;
        let tenders;
        if (paymentMethod === 'split') {
          const card = Math.min(Number(splitCard || 0), serverTotal);
          const cash = Math.max(0, serverTotal - card);
          tenders = [{ method: 'card', amount: card }, { method: 'cash', amount: Number(cashTendered || cash) }].filter((t) => t.amount > 0);
        } else if (paymentMethod === 'cash') {
          tenders = [{ method: 'cash', amount: Number(cashTendered || serverTotal) }];
        } else {
          tenders = [{ method: paymentMethod, amount: serverTotal }];
        }
        const payRes = await fetch(`/api/v1/orders/${created._id}/pay`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ tenders })
        });
        const payData = await payRes.json();
        if (!payRes.ok) throw new Error(`Order ${created.orderNumber} was created but payment failed: ${payData.message}`);
        setRecentPaidOrder({ ...payData.order, changeDue: payData.changeDue });
        setReceiptData(payData.payments);
      } else {
        setRecentPaidOrder({ ...created, paymentStatus: 'pending' });
      }
      setCart([]);
      setShowPayModal(false);
      setCashTendered('');
      setSplitCard('');
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  // Shift Management
  const handleOpenShift = async () => {
    try {
      const res = await fetch('/api/v1/shifts/open', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ openingCash: openingCashInput || 0 })
      });
      const data = await res.json();
      if (data.success) {
        setActiveShift(data.shift);
        setShowShiftModal(false);
      }
    } catch (err) {
      alert(err.message);
    }
  };

  const handleCloseShift = async () => {
    try {
      const res = await fetch('/api/v1/shifts/close', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ countedCash: countedCashInput || 0, closingReason })
      });
      const data = await res.json();
      if (data.success) {
        alert(`Shift Closed! Variance: Rs. ${data.shift.variance} (Expected: Rs. ${data.shift.expectedCash}, Counted: Rs. ${data.shift.countedCash})`);
        setActiveShift(null);
        setShowShiftModal(false);
        setClosingReason('');
      } else {
        alert(data.message || 'Could not close the shift');
      }
    } catch (err) {
      alert(err.message);
    }
  };

  const filteredMenuItems = menuItems.filter(item => {
    const matchesCat = activeCategory ? item.categoryId === activeCategory || item.categoryId?._id === activeCategory : true;
    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  return (
    <div className="flex flex-col lg:flex-row gap-4 sm:gap-6 lg:h-[calc(100dvh-7rem)] lg:overflow-hidden">
      {/* Left Menu & Tables Column */}
      <div className="flex-1 flex flex-col bg-slate-850 rounded-3xl border border-slate-800 overflow-hidden">
        {/* Top Channel Tabs & Shift Bar */}
        <div className="p-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 bg-slate-800 p-1 rounded-xl text-xs font-bold">
            <button
              onClick={() => setOrderType('dine_in')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors ${
                orderType === 'dine_in' ? 'bg-brand-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Utensils className="w-3.5 h-3.5" /> Dine-In
            </button>
            <button
              onClick={() => setOrderType('takeaway')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors ${
                orderType === 'takeaway' ? 'bg-brand-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Package className="w-3.5 h-3.5" /> Takeaway
            </button>
            <button
              onClick={() => setOrderType('delivery')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors ${
                orderType === 'delivery' ? 'bg-brand-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Bike className="w-3.5 h-3.5" /> Delivery
            </button>
          </div>

          {/* Shift status button */}
          <button
            onClick={() => setShowShiftModal(true)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors ${
              activeShift
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
            }`}
          >
            {activeShift ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>{activeShift ? 'Shift Open' : 'Open Shift'}</span>
          </button>
        </div>

        {/* QR guests paying cash - bill is already here, click to auto-fill the payment */}
        {cashRequests.length > 0 && (
          <div className="p-3 bg-amber-500/10 border-b border-amber-500/30 flex items-center gap-2 overflow-x-auto scrollbar-none">
            <span className="text-[10px] font-bold text-amber-300 uppercase tracking-wider shrink-0 mr-1 flex items-center gap-1"><Banknote className="w-3.5 h-3.5" /> Cash bills ({cashRequests.length}):</span>
            {cashRequests.map((r) => (
              <button key={r.sessionId} onClick={() => openBill(r)} className="px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 bg-amber-500 text-slate-900 hover:bg-amber-400 animate-pulse hover:animate-none">
                Table {r.tableName} · Rs. {r.due}
              </button>
            ))}
          </div>
        )}

        {/* Dine-In Tables Selector (Visible when orderType is dine_in) */}
        {orderType === 'dine_in' && (
          <div className="p-3 bg-slate-900/60 border-b border-slate-800 flex items-center gap-2 overflow-x-auto scrollbar-none">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0 mr-1">
              Select Table:
            </span>
            {tables.map(tbl => {
              const isSelected = selectedTable?._id === tbl._id;
              const isOccupied = tbl.status === 'occupied';
              return (
                <button
                  key={tbl._id}
                  onClick={() => setSelectedTable(tbl)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all flex items-center gap-1.5 border ${
                    isSelected
                      ? 'bg-brand-600 border-brand-500 text-white shadow'
                      : isOccupied
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span>{tbl.tableName}</span>
                  <span className={`w-2 h-2 rounded-full ${isOccupied ? 'bg-amber-400' : 'bg-emerald-400'}`}></span>
                </button>
              );
            })}
          </div>
        )}

        {/* Search & Categories */}
        <div className="p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Quick search dishes or SKUs..."
              className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none text-xs">
            <button
              onClick={() => setActiveCategory('')}
              className={`px-3 py-1.5 rounded-xl font-bold shrink-0 transition-colors ${
                activeCategory === '' ? 'bg-brand-600 text-white' : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              All
            </button>
            {categories.map(cat => (
              <button
                key={cat._id}
                onClick={() => setActiveCategory(cat._id)}
                className={`px-3 py-1.5 rounded-xl font-bold shrink-0 transition-colors ${
                  activeCategory === cat._id ? 'bg-brand-600 text-white' : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Menu Grid */}
        <div className="flex-1 overflow-y-auto max-h-[60vh] lg:max-h-none p-3 sm:p-4 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
          {filteredMenuItems.map(item => (
            <button
              key={item._id}
              disabled={!item.isAvailable}
              onClick={() => {
                setSelectedItem(item);
                setIsModalOpen(true);
              }}
              className={`p-3 rounded-2xl border text-left flex flex-col justify-between transition-all ${
                item.isAvailable
                  ? 'bg-slate-800/80 border-slate-700/80 hover:border-brand-500/50 hover:bg-slate-800'
                  : 'bg-slate-900 border-slate-800 opacity-50 cursor-not-allowed'
              }`}
            >
              <div>
                <h4 className="font-bold text-white text-xs leading-snug">{item.name}</h4>
                <span className="text-[10px] text-slate-400 block mt-0.5">{item.prepTimeMinutes || 15} mins</span>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-xs font-black text-brand-400">Rs. {item.basePrice}</span>
                <span className="w-6 h-6 rounded-lg bg-slate-700 text-slate-300 flex items-center justify-center font-bold text-xs">
                  +
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Right Ticket & Billing Panel */}
      <div className="w-full lg:w-96 bg-slate-850 rounded-3xl border border-slate-800 flex flex-col overflow-hidden shrink-0">
        <div className="p-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-brand-400" />
            <h3 className="font-bold text-white text-sm">
              Current Ticket ({orderType.toUpperCase()})
            </h3>
          </div>
          {orderType === 'dine_in' && selectedTable && (
            <span className="px-2.5 py-0.5 rounded-full bg-brand-500/20 text-brand-400 font-bold text-xs">
              Table {selectedTable.tableName}
            </span>
          )}
        </div>

        {/* Delivery fields if delivery order */}
        {orderType === 'delivery' && (
          <div className="p-3 bg-slate-900/40 border-b border-slate-800 space-y-2 text-xs">
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer Name"
              className="w-full px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-white"
            />
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Phone Number"
              className="w-full px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-white"
            />
            <input
              type="text"
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder="Delivery Address"
              className="w-full px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-white"
            />
          </div>
        )}

        {/* Cart items list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2 divide-y divide-slate-800 text-xs">
          {cart.map((item, idx) => (
            <div key={idx} className="pt-2 first:pt-0 flex items-start justify-between gap-2">
              <div className="overflow-hidden">
                <span className="font-bold text-white block truncate">{item.qty}x {item.name}</span>
                {item.variantName && (
                  <span className="text-[10px] text-slate-400 block">Size: {item.variantName}</span>
                )}
                {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                  <span className="text-[10px] text-slate-400 block">
                    +{item.selectedModifiers.map(m => m.name).join(', ')}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-bold text-white">Rs. {item.itemTotal}</span>
                <button
                  onClick={() => removeFromCart(idx)}
                  className="text-slate-500 hover:text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}

          {cart.length === 0 && (
            <div className="py-12 text-center text-slate-500">
              Ticket is empty. Tap items on the left to add.
            </div>
          )}
        </div>

        {/* Bill Calculations & Pay Button */}
        <div className="p-4 bg-slate-900 border-t border-slate-800 space-y-2 text-xs">
          <div className="flex justify-between text-slate-400">
            <span>Subtotal</span>
            <span className="font-semibold text-white">Rs. {subtotal}</span>
          </div>
          <div className="flex justify-between items-center text-slate-400">
            <span>Discount (Rs.)</span>
            <input
              type="number"
              min="0"
              value={discountAmount}
              onChange={(e) => setDiscountAmount(e.target.value)}
              className="w-20 px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-right text-white"
            />
          </div>
          <div className="flex justify-between text-slate-400">
            <span>Sales Tax (5%)</span>
            <span className="font-semibold text-white">Rs. {tax}</span>
          </div>
          {orderType === 'dine_in' && (
            <div className="flex justify-between text-slate-400">
              <span>Service Charge (2%)</span>
              <span className="font-semibold text-white">Rs. {serviceCharge}</span>
            </div>
          )}
          {orderType === 'delivery' && (
            <div className="flex justify-between text-slate-400">
              <span>Delivery Fee</span>
              <span className="font-semibold text-white">Rs. {deliveryFee}</span>
            </div>
          )}
          <div className="pt-2 border-t border-slate-800 flex justify-between text-sm font-extrabold text-white">
            <span>Total Payable</span>
            <span className="text-brand-400 text-base">Rs. {total}</span>
          </div>

          <button
            disabled={cart.length === 0}
            onClick={() => setShowPayModal(true)}
            className={`w-full mt-2 py-3 rounded-xl font-bold text-xs uppercase tracking-wider text-white shadow-lg transition-all flex items-center justify-center gap-2 ${
              cart.length > 0 ? 'bg-brand-600 hover:bg-brand-700 shadow-brand-500/20' : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            <span>Charge & Print Bill (Rs. {total})</span>
          </button>
        </div>
      </div>

      {/* Tender Payment Modal */}
      {showPayModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-sm w-full p-6 text-white space-y-4 animate-in fade-in zoom-in-95">
            <h3 className="font-bold text-sm uppercase tracking-wider">Take Payment (Rs. {total})</h3>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`p-3 rounded-xl border text-center font-bold ${
                  paymentMethod === 'cash' ? 'bg-brand-600 border-brand-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                <Banknote className="mr-1.5 inline h-4 w-4 -mt-0.5" /> Cash
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('card')}
                className={`p-3 rounded-xl border text-center font-bold ${
                  paymentMethod === 'card' ? 'bg-brand-600 border-brand-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                <CreditCard className="mr-1.5 inline h-4 w-4 -mt-0.5" /> Card / Terminal
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('split')}
                className={`p-3 rounded-xl border text-center font-bold ${
                  paymentMethod === 'split' ? 'bg-brand-600 border-brand-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                <Divide className="mr-1.5 inline h-4 w-4 -mt-0.5" /> Split Cash + Card
              </button>
              {orderType === 'delivery' && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cod')}
                  className={`p-3 rounded-xl border text-center font-bold ${
                    paymentMethod === 'cod' ? 'bg-brand-600 border-brand-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  <Bike className="mr-1.5 inline h-4 w-4 -mt-0.5" /> Cash on Delivery
                </button>
              )}
            </div>

            {paymentMethod === 'split' && (
              <div className="space-y-2 text-xs">
                <label className="block text-slate-400 font-bold">Amount on card (Rs.) - the rest is cash</label>
                <input type="number" value={splitCard} onChange={(e) => setSplitCard(e.target.value)} className="w-full p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-bold" />
                <p className="text-slate-400">Cash due: Rs. {Math.max(0, total - Number(splitCard || 0))}</p>
              </div>
            )}
            {paymentMethod === 'cod' && (
              <p className="text-xs text-amber-300">Payment will be collected by the rider and reconciled by the manager.</p>
            )}

            {paymentMethod === 'cash' && (
              <div className="space-y-2 text-xs">
                <label className="block text-slate-400 font-bold">Cash Given by Customer (Rs.)</label>
                <input
                  type="number"
                  value={cashTendered}
                  onChange={(e) => setCashTendered(e.target.value)}
                  placeholder={`e.g. ${total}`}
                  className="w-full p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-bold text-base"
                />
                <div className="flex justify-between font-bold text-sm pt-1">
                  <span className="text-slate-400">Change Due:</span>
                  <span className="text-emerald-400">Rs. {changeDue}</span>
                </div>
              </div>
            )}

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCheckoutAndPay}
                className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold"
              >
                Complete Sale
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print Receipt Preview Modal */}
      {recentPaidOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl font-mono text-xs">
            <div className="text-center border-b pb-3">
              <h3 className="font-extrabold text-base tracking-tight font-sans">{restaurant?.name || 'Restaurant'}</h3>
              <p className="text-[10px] text-slate-500">{restaurant?.address}</p>
              <p className="text-[10px] text-slate-500">{restaurant?.phone ? `Tel: ${restaurant.phone}` : ''}</p>
            </div>

            <div className="flex justify-between text-[11px]">
              <span>Order: {recentPaidOrder.orderNumber}</span>
              <span>{recentPaidOrder.orderType.toUpperCase()}</span>
            </div>

            <div className="divide-y divide-dashed border-y py-2 space-y-1">
              {recentPaidOrder.items.map((item, idx) => (
                <div key={idx} className="flex justify-between text-[11px] pt-1 first:pt-0">
                  <span>{item.qty}x {item.name}</span>
                  <span>Rs. {item.itemTotal}</span>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-right text-[11px]">
              <div className="flex justify-between">
                <span>Subtotal:</span>
                <span>Rs. {recentPaidOrder.subtotal}</span>
              </div>
              <div className="flex justify-between">
                <span>Sales Tax:</span>
                <span>Rs. {recentPaidOrder.tax}</span>
              </div>
              {recentPaidOrder.serviceCharge > 0 && (
                <div className="flex justify-between"><span>Service charge:</span><span>Rs. {recentPaidOrder.serviceCharge}</span></div>
              )}
              {recentPaidOrder.deliveryFee > 0 && (
                <div className="flex justify-between"><span>Delivery fee:</span><span>Rs. {recentPaidOrder.deliveryFee}</span></div>
              )}
              {recentPaidOrder.discount > 0 && (
                <div className="flex justify-between"><span>Discount:</span><span>- Rs. {recentPaidOrder.discount}</span></div>
              )}
              <div className="flex justify-between font-bold text-xs pt-1 border-t">
                <span>Total:</span>
                <span>Rs. {recentPaidOrder.total}</span>
              </div>
              {(receiptData || []).map((p, i) => (
                <div key={i} className="flex justify-between text-[10px] text-slate-500"><span>Paid ({p.method})</span><span>Rs. {p.amount}</span></div>
              ))}
              {recentPaidOrder.changeDue > 0 && (
                <div className="flex justify-between text-[11px]"><span>Change:</span><span>Rs. {recentPaidOrder.changeDue}</span></div>
              )}
              <div className="text-[10px] text-slate-500 uppercase">Status: {String(recentPaidOrder.paymentStatus).replace('_', ' ')}</div>
            </div>

            <div className="text-center pt-2 text-[10px] text-slate-400">
              *** Thank You for Dining with Us! ***
            </div>

            <div className="pt-2 flex justify-between gap-2 font-sans font-bold">
              <button
                onClick={() => setRecentPaidOrder(null)}
                className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800"
              >
                Close
              </button>
              <button
                onClick={() => downloadFile(`/orders/${recentPaidOrder._id}/receipt.pdf`, `receipt-${recentPaidOrder.orderNumber}.pdf`).catch((e) => alert(e.message))}
                className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800"
              >
                PDF
              </button>
              <button
                onClick={() => window.print()}
                className="flex-1 py-2 rounded-xl bg-brand-600 text-white flex items-center justify-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collect a QR table's cash bill (auto-filled) */}
      {billModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-md w-full p-5 text-white space-y-4 my-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm uppercase tracking-wider">Table {billModal.tableName} - Collect Bill</h3>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">Guest chose CASH</span>
            </div>
            <div className="max-h-72 overflow-y-auto rounded-2xl"><BillSlip slip={billModal} id="slip-preview" /></div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button type="button" onClick={() => setBillMethod('cash')} className={`p-2.5 rounded-xl border font-bold ${billMethod === 'cash' ? 'bg-brand-600 border-brand-500 text-slate-950' : 'bg-slate-800 border-slate-700 text-slate-400'}`}><Banknote className="mr-1.5 inline h-4 w-4 -mt-0.5" />Cash</button>
              <button type="button" onClick={() => setBillMethod('card')} className={`p-2.5 rounded-xl border font-bold ${billMethod === 'card' ? 'bg-brand-600 border-brand-500 text-slate-950' : 'bg-slate-800 border-slate-700 text-slate-400'}`}><CreditCard className="mr-1.5 inline h-4 w-4 -mt-0.5" />Card / Terminal</button>
            </div>
            {billMethod === 'cash' && (
              <div className="space-y-2 text-xs">
                <label className="block text-slate-400 font-bold">Cash received (Rs.) - auto-filled with the bill</label>
                <input type="number" value={billTendered} onChange={(e) => setBillTendered(e.target.value)} className="w-full p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-bold text-base" />
                <div className="flex justify-between font-bold text-sm"><span className="text-slate-400">Change due:</span><span className="text-emerald-400">Rs. {Math.max(0, Number(billTendered || 0) - billModal.due)}</span></div>
              </div>
            )}
            {billError && <p className="text-xs text-rose-400 font-semibold">{billError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setBillModal(null)} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold">Cancel</button>
              <button type="button" disabled={billBusy} onClick={collectBill} className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50">{billBusy ? 'Saving…' : `Collect Rs. ${billModal.due} & Settle`}</button>
            </div>
          </div>
        </div>
      )}

      {/* Final slip with PAYMENT SUCCESS watermark */}
      {paidSlip && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-sm w-full space-y-3 my-auto">
            <BillSlip slip={paidSlip} />
            <div className="flex gap-2 font-bold text-xs">
              <button onClick={() => setPaidSlip(null)} className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-800">Close</button>
              <button onClick={printSlip} className="flex-1 py-2.5 rounded-xl bg-brand-600 text-white flex items-center justify-center gap-1.5"><Printer className="w-3.5 h-3.5" /> Print</button>
            </div>
          </div>
        </div>
      )}

      {/* Shift Open/Close Modal */}
      {showShiftModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-sm w-full p-6 text-white space-y-4">
            <h3 className="font-bold text-sm">
              {activeShift ? 'Close Cashier Shift' : 'Open New Cashier Shift'}
            </h3>

            {activeShift ? (
              <div className="space-y-3 text-xs">
                <p className="text-slate-400">Shift opened at: {new Date(activeShift.openedAt).toLocaleTimeString()}</p>
                <p className="text-slate-400">Opening Cash: Rs. {activeShift.openingCash}</p>
                <div>
                  <label className="block text-slate-400 mb-1 font-bold">Counted Cash in Drawer (Rs.)</label>
                  <input
                    type="number"
                    value={countedCashInput}
                    onChange={(e) => setCountedCashInput(e.target.value)}
                    className="w-full p-2 bg-slate-800 border border-slate-700 rounded-xl text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1 font-bold">Reason (required if the drawer is short or over)</label>
                  <input type="text" value={closingReason} onChange={(e) => setClosingReason(e.target.value)} className="w-full p-2 bg-slate-800 border border-slate-700 rounded-xl text-white" />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button onClick={() => setShowShiftModal(false)} className="px-3 py-1.5 rounded-lg bg-slate-800">Cancel</button>
                  <button onClick={handleCloseShift} className="px-4 py-1.5 rounded-lg bg-rose-600 text-white font-bold">Close Shift</button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1 font-bold">Opening Cash in Drawer (Rs.)</label>
                  <input
                    type="number"
                    value={openingCashInput}
                    onChange={(e) => setOpeningCashInput(e.target.value)}
                    placeholder="e.g. 5000"
                    className="w-full p-2 bg-slate-800 border border-slate-700 rounded-xl text-white font-bold"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button onClick={() => setShowShiftModal(false)} className="px-3 py-1.5 rounded-lg bg-slate-800">Cancel</button>
                  <button onClick={handleOpenShift} className="px-4 py-1.5 rounded-lg bg-brand-600 text-white font-bold">Start Shift</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Item Customizer Modal */}
      <ItemCustomizerModal
        item={selectedItem}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onAddToCart={handleAddToCart}
      />
    </div>
  );
};
