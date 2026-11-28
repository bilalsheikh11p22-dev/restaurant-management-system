import crypto from 'crypto';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Table } from '../models/Table.js';
import { TableSession } from '../models/TableSession.js';
import { ServiceRequest } from '../models/ServiceRequest.js';
import { RestaurantSettings } from '../models/RestaurantSettings.js';
import { recordPayment } from '../services/paymentService.js';
import { resolveQrToken, qrErrorResponse, validateGuestSession } from '../services/qrService.js';
import { emitEvent } from '../services/socketService.js';
import { logAudit } from '../utils/audit.js';

const round = (n) => Math.round(Number(n) * 100) / 100;
const STAFF_ROOMS = ['role:cashier', 'role:waiter', 'role:manager', 'role:owner'];
const notifyStaff = (event, data) => STAFF_ROOMS.forEach((r) => emitEvent(r, event, data));

const liveOrders = (sessionId) => Order.find({ tableSessionId: sessionId, orderStatus: { $ne: 'cancelled' } }).sort({ createdAt: 1 });

/**
 * One slip for the whole table session (all orders of the table together).
 * state: 'paid' -> "PAYMENT SUCCESS" watermark, 'awaiting_cash' -> bill is with waiter/cashier, 'unpaid'.
 */
export const buildSessionSlip = async (session, table) => {
  const orders = await liveOrders(session._id);
  const payments = orders.length
    ? await Payment.find({ orderId: { $in: orders.map((o) => o._id) }, type: 'payment', status: 'completed' }).sort({ createdAt: 1 })
    : [];
  const settings = (await RestaurantSettings.findOne()) || {};
  const sum = (k) => orders.reduce((s, o) => s + (o[k] || 0), 0);
  const total = sum('total');
  const paid = sum('paidAmount');
  const due = Math.max(0, round(total - paid));
  const req = session.paymentRequest || {};
  const state = orders.length && due <= 0 ? 'paid' : req.status === 'awaiting_cash' ? 'awaiting_cash' : 'unpaid';
  const methods = [...new Set(payments.map((p) => (p.method === 'digital' ? 'online' : p.method)))];
  return {
    state,
    sessionId: session._id,
    tableId: table?._id,
    tableName: table?.tableName,
    billNo: `BILL-${String(session._id).slice(-6).toUpperCase()}`,
    restaurant: { name: settings.name, address: settings.address, phone: settings.phone, currencySymbol: settings.currencySymbol || 'Rs.', taxPercent: settings.taxPercent },
    orderNumbers: orders.map((o) => o.orderNumber),
    orderIds: orders.map((o) => o._id),
    items: orders.flatMap((o) => o.items.map((it) => ({
      qty: it.qty, name: it.name, variantName: it.variantName, itemTotal: it.itemTotal,
      modifiers: (it.selectedModifiers || []).map((m) => m.name)
    }))),
    subtotal: sum('subtotal'), discount: sum('discount'), tax: sum('tax'), serviceCharge: sum('serviceCharge'),
    total, paid, due,
    method: state === 'paid' ? (methods.join(' + ') || req.method || 'cash') : (req.method || null),
    changeGiven: payments.reduce((s, p) => s + (p.changeGiven || 0), 0),
    tendered: payments.reduce((s, p) => s + (p.tendered || 0), 0),
    transactionRef: req.transactionRef || payments.find((p) => p.transactionRef)?.transactionRef,
    receivedBy: payments.find((p) => p.receivedBy)?.receivedBy,
    requestedAt: req.requestedAt,
    paidAt: state === 'paid' ? (req.paidAt || payments[payments.length - 1]?.createdAt) : null,
    guestCount: session.guestCount
  };
};

const resolveGuest = async (req, res) => {
  const resolved = await resolveQrToken(req.params.token);
  if (resolved.status !== 'ok') { qrErrorResponse(res, resolved.status); return null; }
  const sessionToken = String(req.body?.sessionToken || req.query?.sessionToken || '');
  const check = await validateGuestSession(resolved.table, sessionToken);
  if (!check.session) { res.status(403).json({ success: false, errorCode: check.code, message: check.message }); return null; }
  return { table: resolved.table, session: check.session, ok: check.ok, check };
};

// ---------- Guest (public, QR session token) ----------

export const getQrSlip = async (req, res) => {
  try {
    const g = await resolveGuest(req, res);
    if (!g) return undefined;
    return res.json({ success: true, slip: await buildSessionSlip(g.session, g.table) });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/** Guest pays the whole table bill online (simulated gateway until a real provider is wired). */
export const payQrOnline = async (req, res) => {
  try {
    const g = await resolveGuest(req, res);
    if (!g) return undefined;
    if (!g.ok) return res.status(410).json({ success: false, errorCode: g.check.code, message: g.check.message });
    const settings = (await RestaurantSettings.findOne()) || {};
    if (settings.onlinePaymentEnabled === false) return res.status(400).json({ success: false, message: 'Online payment is currently unavailable. Please choose cash.' });

    const orders = (await liveOrders(g.session._id)).filter((o) => round(o.total - o.paidAmount) > 0);
    if (!orders.length) return res.status(400).json({ success: false, message: 'There is nothing to pay on this table right now.' });

    const ref = `SIM-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    let amount = 0;
    for (const o of orders) {
      const due = round(o.total - o.paidAmount);
      await recordPayment({ orderId: o._id, tenders: [{ method: 'digital', amount: due, reference: ref }], user: null });
      amount += due;
    }
    await TableSession.updateOne({ _id: g.session._id }, { $set: { paymentRequest: { method: 'online', status: 'paid', amount: round(amount), requestedAt: new Date(), paidAt: new Date(), collectedBy: 'ONLINE_GATEWAY', transactionRef: ref } } });
    const session = await TableSession.findById(g.session._id);
    notifyStaff('bill:paid', { tableName: g.table.tableName, amount: round(amount), method: 'online' });
    await logAudit({ action: 'QR_BILL_PAID_ONLINE', entityType: 'TableSession', entityId: g.session._id, details: { table: g.table.tableName, amount: round(amount), ref } });
    return res.json({ success: true, slip: await buildSessionSlip(session, g.table) });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

/** Guest chooses to pay cash: the bill goes to the waiter and to the cashier's screen. */
export const requestQrCash = async (req, res) => {
  try {
    const g = await resolveGuest(req, res);
    if (!g) return undefined;
    if (!g.ok) return res.status(410).json({ success: false, errorCode: g.check.code, message: g.check.message });
    const slipBefore = await buildSessionSlip(g.session, g.table);
    if (!slipBefore.orderIds.length) return res.status(400).json({ success: false, message: 'Order something first, then ask for the bill.' });
    if (slipBefore.state === 'paid') return res.status(400).json({ success: false, message: 'This bill is already paid.' });

    g.session.status = 'bill_requested';
    g.session.paymentRequest = { method: 'cash', status: 'awaiting_cash', amount: slipBefore.due, requestedAt: new Date() };
    await g.session.save();

    let sr = await ServiceRequest.findOne({ tableSessionId: g.session._id, requestType: 'request_bill', status: { $in: ['new', 'accepted', 'in_progress'] } });
    const note = `CASH payment - bill Rs. ${slipBefore.due} sent to cashier`;
    if (sr) { sr.note = note; await sr.save(); }
    else sr = await ServiceRequest.create({ tableId: g.table._id, tableSessionId: g.session._id, requestType: 'request_bill', note, status: 'new' });

    const slip = await buildSessionSlip(g.session, g.table);
    const payload = { id: sr._id, tableId: g.table._id, tableName: g.table.tableName, area: g.table.area, requestType: 'request_bill', note, createdAt: sr.createdAt, status: sr.status };
    emitEvent('role:waiter', 'service-request:new', payload);
    emitEvent('role:manager', 'service-request:new', payload);
    emitEvent('role:cashier', 'service-request:new', payload);
    notifyStaff('bill:cash-request', { sessionId: g.session._id, tableName: g.table.tableName, amount: slip.due });
    await logAudit({ action: 'QR_BILL_CASH_REQUESTED', entityType: 'TableSession', entityId: g.session._id, details: { table: g.table.tableName, amount: slip.due } });
    return res.json({ success: true, slip });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---------- Staff (cashier / waiter / manager / owner) ----------

/** Bills that guests asked to pay in cash - the cashier screen auto-fills from these. */
export const listCashRequests = async (req, res) => {
  try {
    const sessions = await TableSession.find({ 'paymentRequest.status': 'awaiting_cash', status: { $nin: ['settled', 'closed', 'expired'] } }).sort({ 'paymentRequest.requestedAt': 1 });
    const slips = [];
    for (const s of sessions) {
      const table = await Table.findById(s.tableId);
      const slip = await buildSessionSlip(s, table);
      if (slip.state === 'awaiting_cash') slips.push(slip);
    }
    return res.json({ success: true, requests: slips });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getSessionSlip = async (req, res) => {
  try {
    const session = await TableSession.findById(req.params.id);
    if (!session) return res.status(404).json({ success: false, message: 'Table session not found' });
    return res.json({ success: true, slip: await buildSessionSlip(session, await Table.findById(session.tableId)) });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/** Cashier collects the table's bill (cash or card). Money is split across the session's orders. */
export const collectSessionPayment = async (req, res) => {
  try {
    const session = await TableSession.findById(req.params.id);
    if (!session) return res.status(404).json({ success: false, message: 'Table session not found' });
    const table = await Table.findById(session.tableId);
    const method = req.body.method === 'card' ? 'card' : 'cash';
    const orders = (await liveOrders(session._id)).filter((o) => round(o.total - o.paidAmount) > 0);
    if (!orders.length) return res.status(400).json({ success: false, message: 'This bill is already paid.' });
    const totalDue = round(orders.reduce((s, o) => s + (o.total - o.paidAmount), 0));
    const tendered = method === 'cash' ? round(req.body.tendered ?? totalDue) : totalDue;
    if (!(tendered >= totalDue)) return res.status(400).json({ success: false, message: `Cash received (${tendered}) is less than the bill (${totalDue}).` });

    let left = tendered;
    for (let i = 0; i < orders.length; i += 1) {
      const o = orders[i];
      const due = round(o.total - o.paidAmount);
      const last = i === orders.length - 1;
      const amount = method === 'cash' && last ? left : due; // change is only ever given on the last cash tender
      await recordPayment({ orderId: o._id, tenders: [{ method, amount }], user: req.user });
      left = round(left - due);
    }
    await TableSession.updateOne({ _id: session._id }, { $set: { 'paymentRequest.method': method, 'paymentRequest.status': 'paid', 'paymentRequest.paidAt': new Date(), 'paymentRequest.collectedBy': req.user.name, 'paymentRequest.amount': totalDue } });
    const fresh = await TableSession.findById(session._id);
    if (table?.activeQrToken) emitEvent(`table:${table.activeQrToken}`, 'order:updated', { sessionId: session._id });
    notifyStaff('bill:paid', { tableName: table?.tableName, amount: totalDue, method });
    await logAudit({ req, action: 'QR_BILL_COLLECTED', entityType: 'TableSession', entityId: session._id, details: { table: table?.tableName, amount: totalDue, method } });
    return res.json({ success: true, slip: await buildSessionSlip(fresh, table) });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};
