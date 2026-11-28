import { Shift } from '../models/Shift.js';
import { Expense } from '../models/Expense.js';
import { Reservation } from '../models/Reservation.js';
import { Order } from '../models/Order.js';
import { RestaurantSettings } from '../models/RestaurantSettings.js';
import { Payment } from '../models/Payment.js';
import { AuditLog } from '../models/AuditLog.js';
import { Review } from '../models/Review.js';
import { Ingredient } from '../models/Ingredient.js';
import { DeliveryAssignment } from '../models/DeliveryAssignment.js';
import { computeShiftTotals } from '../services/paymentService.js';
import { logAudit } from '../utils/audit.js';

// --- SHIFTS ---
export const getActiveShift = async (req, res) => {
  try {
    const shift = await Shift.findOne({ cashierId: req.user._id, status: 'open' }).sort({ openedAt: -1 });
    return res.json({ success: true, shift });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const openShift = async (req, res) => {
  try {
    const { openingCash } = req.body;
    const existing = await Shift.findOne({ cashierId: req.user._id, status: 'open' });
    if (existing) {
      return res.status(400).json({ success: false, message: 'You already have an open shift' });
    }

    const shift = await Shift.create({
      cashierId: req.user._id,
      cashierName: req.user.name,
      openingCash: Number(openingCash || 0),
      status: 'open'
    });

    return res.status(201).json({ success: true, shift });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const closeShift = async (req, res) => {
  try {
    const { countedCash, closingReason } = req.body;
    const shift = await Shift.findOne({ cashierId: req.user._id, status: 'open' });
    if (!shift) return res.status(404).json({ success: false, message: 'No open shift found' });

    // Totals come from this cashier's own tender records inside this shift only
    const totals = await computeShiftTotals(shift);
    const counted = Number(countedCash || 0);
    const variance = counted - totals.expectedCash;
    if (variance !== 0 && !String(closingReason || '').trim()) {
      return res.status(400).json({ success: false, message: `Cash is ${variance < 0 ? 'short' : 'over'} by ${Math.abs(variance)} - please add a reason to close the shift.`, expectedCash: totals.expectedCash });
    }

    shift.cashSales = totals.cashSales;
    shift.cashRefunds = totals.cashRefunds;
    shift.cardSales = totals.cardSales;
    shift.digitalSales = totals.digitalSales;
    shift.orderCount = totals.orderCount;
    shift.expectedCash = totals.expectedCash;
    shift.countedCash = counted;
    shift.variance = variance;
    shift.closingReason = closingReason || '';
    shift.status = 'closed';
    shift.closedAt = new Date();

    await shift.save();
    await logAudit({ req, action: 'SHIFT_CLOSED', entityType: 'Shift', entityId: shift._id, severity: variance ? 'warning' : 'info', details: { expected: totals.expectedCash, counted, variance } });

    return res.json({ success: true, shift });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getShiftHistory = async (req, res) => {
  try {
    const filter = ['owner', 'manager'].includes(req.user.role) ? {} : { cashierId: req.user._id };
    const shifts = await Shift.find(filter).sort({ openedAt: -1 }).limit(60);
    return res.json({ success: true, shifts });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// --- EXPENSES ---
export const getExpenses = async (req, res) => {
  try {
    const expenses = await Expense.find().sort({ date: -1 });
    return res.json({ success: true, expenses });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const createExpense = async (req, res) => {
  try {
    const { title, category, amount, paymentMethod, note } = req.body;
    const expense = await Expense.create({
      title,
      category,
      amount: Number(amount),
      paymentMethod,
      note,
      createdBy: req.user.name
    });
    return res.status(201).json({ success: true, expense });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const updateExpense = async (req, res) => {
  try {
    const allowed = ['title', 'category', 'amount', 'paymentMethod', 'note'];
    const update = {};
    for (const k of allowed) if (req.body[k] !== undefined) update[k] = k === 'amount' ? Number(req.body[k]) : req.body[k];
    const expense = await Expense.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!expense) return res.status(404).json({ success: false, message: 'Expense not found' });
    await logAudit({ req, action: 'EXPENSE_UPDATED', entityType: 'Expense', entityId: expense._id });
    return res.json({ success: true, expense });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const deleteExpense = async (req, res) => {
  try {
    const expense = await Expense.findByIdAndDelete(req.params.id);
    if (!expense) return res.status(404).json({ success: false, message: 'Expense not found' });
    await logAudit({ req, action: 'EXPENSE_DELETED', entityType: 'Expense', entityId: expense._id, severity: 'warning', details: { title: expense.title, amount: expense.amount } });
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// --- RESERVATIONS ---
export const getReservations = async (req, res) => {
  try {
    const reservations = await Reservation.find().sort({ dateTime: 1 });
    return res.json({ success: true, reservations });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const createReservation = async (req, res) => {
  try {
    const { guestName, phone, dateTime, partySize, tableId, tableName, notes, specialRequests } = req.body;
    if (!guestName || !phone || !dateTime || !(Number(partySize) >= 1)) {
      return res.status(400).json({ success: false, message: 'Guest name, phone, date/time and party size are required' });
    }
    const reservation = await Reservation.create({ guestName, phone, dateTime, partySize: Number(partySize), tableId, tableName, notes, specialRequests, status: 'confirmed' });
    return res.status(201).json({ success: true, reservation });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const createPublicReservation = async (req, res) => {
  try {
    const { guestName, phone, dateTime, partySize, notes } = req.body;
    if (!String(guestName || '').trim() || !/^[+\d][\d\s\-()]{6,19}$/.test(String(phone || '').trim()) || !dateTime || !(Number(partySize) >= 1 && Number(partySize) <= 20)) {
      return res.status(400).json({ success: false, message: 'Please enter your name, a valid phone number, date/time and party size (1-20).' });
    }
    if (new Date(dateTime) < new Date()) return res.status(400).json({ success: false, message: 'Please choose a future date and time.' });
    const reservation = await Reservation.create({
      guestName: String(guestName).trim().slice(0, 80), phone: String(phone).trim(), dateTime, partySize: Number(partySize),
      notes: String(notes || '').slice(0, 300), status: 'pending'
    });
    return res.status(201).json({ success: true, reservation: { id: reservation._id, status: reservation.status, dateTime: reservation.dateTime } });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const updateReservationStatus = async (req, res) => {
  try {
    const { status, dateTime, partySize, tableId, tableName, notes } = req.body;
    if (status && !['pending', 'confirmed', 'seated', 'completed', 'cancelled', 'no_show'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }
    const update = {};
    if (status) update.status = status;
    if (dateTime) update.dateTime = dateTime;
    if (partySize) update.partySize = Number(partySize);
    if (tableId !== undefined) update.tableId = tableId || undefined;
    if (tableName !== undefined) update.tableName = tableName;
    if (notes !== undefined) update.notes = notes;
    const reservation = await Reservation.findByIdAndUpdate(req.params.id, update, { new: true });
    if (!reservation) return res.status(404).json({ success: false, message: 'Reservation not found' });
    return res.json({ success: true, reservation });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// --- REPORTS & ANALYTICS ---
const rangeStart = (range = 'today') => {
  const d = new Date();
  if (range === 'today') d.setHours(0, 0, 0, 0);
  else if (range === 'week') d.setDate(d.getDate() - 7);
  else if (range === 'month') d.setDate(d.getDate() - 30);
  else if (range === 'year') d.setDate(d.getDate() - 365);
  else return new Date(0);
  return d;
};

export const getReportsSummary = async (req, res) => {
  try {
    const { range = 'today', source } = req.query;
    const startDate = rangeStart(range);
    const filter = { createdAt: { $gte: startDate }, orderStatus: { $ne: 'cancelled' } };
    if (source) filter.orderSource = String(source);
    const orders = await Order.find(filter);

    const sum = (arr, k) => arr.reduce((s, o) => s + (o[k] || 0), 0);
    const totalOrders = orders.length;
    const grossSales = sum(orders, 'subtotal');
    const netSales = sum(orders, 'total');
    const avgOrderValue = totalOrders ? Math.round(netSales / totalOrders) : 0;

    // Payment breakdown from REAL tender records (not order totals)
    const pays = await Payment.find({ createdAt: { $gte: startDate }, status: 'completed' });
    const tender = (type, method) => pays.filter((p) => p.type === type && p.method === method).reduce((s, p) => s + p.amount, 0);
    const paymentBreakdown = {
      cash: tender('payment', 'cash') - tender('refund', 'cash'),
      card: tender('payment', 'card') - tender('refund', 'card'),
      digital: tender('payment', 'digital') - tender('refund', 'digital'),
      cod: tender('payment', 'cod')
    };
    const refunds = pays.filter((p) => p.type === 'refund').reduce((s, p) => s + p.amount, 0);

    const sourceBreakdown = {
      pos: orders.filter((o) => o.orderSource === 'POS').length,
      qr: orders.filter((o) => o.orderSource === 'QR').length,
      website: orders.filter((o) => o.orderSource === 'WEBSITE').length
    };

    const itemMap = {};
    for (const ord of orders) for (const it of ord.items) {
      itemMap[it.name] = itemMap[it.name] || { name: it.name, qty: 0, revenue: 0 };
      itemMap[it.name].qty += it.qty;
      itemMap[it.name].revenue += it.itemTotal;
    }
    const popularItems = Object.values(itemMap).sort((a, b) => b.qty - a.qty).slice(0, 5);

    const expenses = await Expense.find({ date: { $gte: startDate } });
    const totalExpenses = expenses.reduce((s, e) => s + (e.amount || 0), 0);

    const codOutstanding = await Order.aggregate([
      { $match: { 'cod.status': { $in: ['collected', 'handed_over'] } } },
      { $group: { _id: null, amount: { $sum: '$cod.collectedAmount' }, n: { $sum: 1 } } }
    ]);

    const ratings = await Review.aggregate([
      { $match: { status: 'published', createdAt: { $gte: startDate } } },
      { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } }
    ]);

    // daily series for charts
    const daily = {};
    for (const o of orders) {
      const k = o.createdAt.toISOString().slice(0, 10);
      daily[k] = daily[k] || { date: k, orders: 0, sales: 0 };
      daily[k].orders += 1;
      daily[k].sales += o.total || 0;
    }

    return res.json({
      success: true,
      summary: {
        range,
        totalOrders,
        grossSales,
        totalTax: sum(orders, 'tax'),
        totalServiceCharge: sum(orders, 'serviceCharge'),
        totalDiscounts: sum(orders, 'discount'),
        totalDeliveryFees: sum(orders, 'deliveryFee'),
        netSales,
        refunds,
        totalExpenses,
        profitEstimate: netSales - refunds - totalExpenses,
        avgOrderValue,
        paymentBreakdown,
        sourceBreakdown,
        popularItems,
        codOutstanding: { amount: codOutstanding[0]?.amount || 0, orders: codOutstanding[0]?.n || 0 },
        rating: { average: ratings[0] ? Math.round(ratings[0].avg * 10) / 10 : 0, count: ratings[0]?.n || 0 },
        daily: Object.values(daily).sort((a, b) => a.date.localeCompare(b.date))
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

const csvCell = (v) => {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (headers, rows) => [headers.join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n');

/** CSV exports (open directly in Excel). type: sales | payments | inventory | delivery | reviews */
export const exportReport = async (req, res) => {
  try {
    const { type = 'sales', range = 'month' } = req.query;
    const since = rangeStart(range);
    let csv = '';
    if (type === 'sales') {
      const orders = await Order.find({ createdAt: { $gte: since } }).sort({ createdAt: -1 });
      csv = toCsv(['Order', 'Date', 'Source', 'Type', 'Status', 'Subtotal', 'Discount', 'Tax', 'Service', 'Delivery fee', 'Total', 'Payment', 'Payment status'],
        orders.map((o) => [o.orderNumber, o.createdAt.toISOString(), o.orderSource, o.orderType, o.orderStatus, o.subtotal, o.discount, o.tax, o.serviceCharge, o.deliveryFee, o.total, o.paymentMethod, o.paymentStatus]));
    } else if (type === 'payments') {
      const pays = await Payment.find({ createdAt: { $gte: since } }).sort({ createdAt: -1 });
      csv = toCsv(['Date', 'Order', 'Type', 'Method', 'Amount', 'Status', 'Received by', 'Reference', 'Reason'],
        pays.map((p) => [p.createdAt.toISOString(), p.orderNumber, p.type, p.method, p.amount, p.status, p.receivedBy, p.transactionRef, p.reason]));
    } else if (type === 'inventory') {
      const ing = await Ingredient.find().sort({ name: 1 });
      csv = toCsv(['Ingredient', 'Unit', 'On hand', 'Reorder level', 'Avg cost', 'Value', 'Low stock'],
        ing.map((i) => [i.name, i.unit, i.currentQty, i.reorderLevel, i.unitCost, Math.round(Math.max(0, i.currentQty) * i.unitCost * 100) / 100, i.currentQty <= i.reorderLevel ? 'YES' : '']));
    } else if (type === 'delivery') {
      const a = await DeliveryAssignment.find({ createdAt: { $gte: since } }).populate('riderId', 'name').populate('orderId', 'orderNumber deliveryArea total');
      csv = toCsv(['Offered', 'Order', 'Area', 'Rider', 'Method', 'Attempt', 'Status', 'Response sec', 'Delivered at'],
        a.map((x) => [x.offeredAt?.toISOString?.(), x.orderId?.orderNumber, x.orderId?.deliveryArea, x.riderId?.name, x.assignmentMethod, x.attemptNumber, x.status, x.responseSeconds, x.deliveredAt?.toISOString?.()]));
    } else if (type === 'reviews') {
      const r = await Review.find({ createdAt: { $gte: since }, status: { $ne: 'deleted' } }).sort({ createdAt: -1 });
      csv = toCsv(['Date', 'Item', 'Rating', 'Source', 'Status', 'Comment', 'Reply'], r.map((x) => [x.createdAt.toISOString(), x.itemName, x.rating, x.orderSource, x.status, x.comment, x.managerReply?.text]));
    } else {
      return res.status(400).json({ success: false, message: 'Unknown report type' });
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${type}-report-${range}.csv"`);
    return res.send('\uFEFF' + csv);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const listPayments = async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = String(req.query.status);
    if (req.query.type) filter.type = String(req.query.type);
    if (req.query.range) filter.createdAt = { $gte: rangeStart(String(req.query.range)) };
    const payments = await Payment.find(filter).sort({ createdAt: -1 }).limit(300);
    return res.json({ success: true, payments });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getAuditLogs = async (req, res) => {
  try {
    const { action, actor, severity, entityType } = req.query;
    const filter = {};
    if (action) filter.action = { $regex: String(action).replace(/[.*+?^${}()|[\]\\]/g, ''), $options: 'i' };
    if (actor) filter.actorName = { $regex: String(actor).replace(/[.*+?^${}()|[\]\\]/g, ''), $options: 'i' };
    if (severity) filter.severity = String(severity);
    if (entityType) filter.entityType = String(entityType);
    const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(Math.min(Number(req.query.limit) || 150, 500));
    return res.json({ success: true, logs });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// --- SETTINGS ---
const PUBLIC_FIELDS = ['name', 'tagline', 'address', 'phone', 'email', 'currency', 'currencySymbol', 'taxPercent', 'serviceChargePercent',
  'defaultDeliveryFee', 'minOrderAmount', 'openingTime', 'closingTime', 'timezone', 'isOnlineOrderingOpen', 'onlinePaymentEnabled', 'zones',
  'heroBanners', 'aboutTitle', 'aboutText', 'openingHoursText', 'mapEmbedUrl', 'socials', 'allowReviewEdit', 'allowReviewDelete', 'helpfulVotesEnabled', 'deliveryOtpRequired'];
const OWNER_FIELDS = [...PUBLIC_FIELDS, 'qrSiteUrl', 'autoDeliveryAssignment', 'maxRiderActiveJobs', 'deliveryAssignmentTimeoutSeconds', 'maxAssignmentAttempts',
  'purchaseApprovalRequired', 'refundApprovalLimit', 'maxCashierDiscountPercent', 'blockOrdersOnStockShortage'];

export const getSettings = async (req, res) => {
  try {
    let settings = await RestaurantSettings.findOne();
    if (!settings) settings = await RestaurantSettings.create({});
    const obj = settings.toObject();
    const isStaff = !!req.user;
    const fields = isStaff ? OWNER_FIELDS : PUBLIC_FIELDS;
    const out = { _id: obj._id };
    for (const f of fields) out[f] = obj[f];
    return res.json({ success: true, settings: out });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const updateSettings = async (req, res) => {
  try {
    const update = {};
    for (const f of OWNER_FIELDS) if (req.body[f] !== undefined) update[f] = req.body[f];
    for (const k of ['taxPercent', 'serviceChargePercent', 'defaultDeliveryFee', 'minOrderAmount', 'maxRiderActiveJobs', 'refundApprovalLimit']) {
      if (update[k] !== undefined && (Number.isNaN(Number(update[k])) || Number(update[k]) < 0)) {
        return res.status(400).json({ success: false, message: `${k} must be a positive number` });
      }
    }
    let settings = await RestaurantSettings.findOne();
    settings = settings
      ? await RestaurantSettings.findByIdAndUpdate(settings._id, update, { new: true, runValidators: true })
      : await RestaurantSettings.create(update);
    await logAudit({ req, action: 'SETTINGS_UPDATED', entityType: 'RestaurantSettings', entityId: settings._id, details: { fields: Object.keys(update) } });
    return res.json({ success: true, settings });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};
