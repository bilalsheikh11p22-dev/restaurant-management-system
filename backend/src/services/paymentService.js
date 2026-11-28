import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Shift } from '../models/Shift.js';
import { Table } from '../models/Table.js';
import { TableSession } from '../models/TableSession.js';
import { RestaurantSettings } from '../models/RestaurantSettings.js';
import { emitEvent } from './socketService.js';
import { logAudit } from '../utils/audit.js';

const round = (n) => Math.round(Number(n) * 100) / 100;

const statusFor = (order) => {
  if (order.refundedAmount > 0 && order.paidAmount <= 0) return 'refunded';
  if (order.refundedAmount > 0 && order.paidAmount < order.total) return 'partially_refunded';
  if (order.paidAmount >= order.total) return 'paid';
  if (order.paidAmount > 0) return 'partially_paid';
  return order.paymentStatus === 'cod_collected' ? 'cod_collected' : 'pending';
};

/**
 * Records one or more tenders (split payment) against an order.
 * tenders: [{ method: 'cash'|'card'|'digital', amount, reference }]
 */
export const recordPayment = async ({ orderId, tenders, user }) => {
  const order = await Order.findById(orderId);
  if (!order) throw new Error('Order not found');
  if (order.orderStatus === 'cancelled') throw new Error('Cannot take payment for a cancelled order');
  if (!Array.isArray(tenders) || !tenders.length) throw new Error('No payment tender supplied');

  let remaining = round(order.total - order.paidAmount);
  if (remaining <= 0) throw new Error('This order is already fully paid');

  const shift = user ? await Shift.findOne({ cashierId: user._id, status: 'open' }) : null;
  const payments = [];
  let changeDue = 0;

  // non-cash first so that change is only ever given on the final cash tender
  const ordered = [...tenders].sort((a, b) => (a.method === 'cash') - (b.method === 'cash'));
  for (const t of ordered) {
    const amount = round(t.amount);
    if (!['cash', 'card', 'digital'].includes(t.method)) throw new Error(`Unsupported payment method: ${t.method}`);
    if (!(amount > 0)) throw new Error('Payment amount must be greater than zero');
    if (remaining <= 0) break;

    const applied = Math.min(amount, remaining);
    if (t.method !== 'cash' && amount > remaining + 0.001) {
      throw new Error(`${t.method} payment (${amount}) is more than the amount due (${remaining})`);
    }
    const change = t.method === 'cash' ? round(amount - applied) : 0;
    changeDue += change;
    remaining = round(remaining - applied);

    payments.push(await Payment.create({
      orderId: order._id,
      orderNumber: order.orderNumber,
      type: 'payment',
      method: t.method,
      amount: applied,
      tendered: amount,
      changeGiven: change,
      status: 'completed',
      receivedBy: user?.name,
      receivedById: user?._id,
      shiftId: shift?._id,
      transactionRef: t.reference
    }));
  }

  const applied = payments.reduce((s, p) => s + p.amount, 0);
  const updated = await Order.findOneAndUpdate({ _id: order._id }, { $inc: { paidAmount: applied } }, { new: true });
  updated.paymentStatus = statusFor(updated);
  updated.changeDue = changeDue;
  updated.paymentMethod = payments[payments.length - 1]?.method || updated.paymentMethod;
  await updated.save();

  await logAudit({ user, action: 'PAYMENT_RECORDED', entityType: 'Order', entityId: order._id,
    details: { orderNumber: order.orderNumber, tenders: payments.map((p) => ({ method: p.method, amount: p.amount })) } });

  emitEvent('all', 'order:updated', updated);
  if (updated.paymentStatus === 'paid') await settleSessionIfPaid(updated);
  return { order: updated, payments, changeDue };
};

/** When every order of a dine-in table session is paid, settle the session and free the table. */
export const settleSessionIfPaid = async (order) => {
  if (!order.tableSessionId) return false;
  const orders = await Order.find({ tableSessionId: order.tableSessionId, orderStatus: { $ne: 'cancelled' } });
  if (!orders.length || orders.some((o) => o.paymentStatus !== 'paid')) return false;

  const session = await TableSession.findById(order.tableSessionId);
  if (!session || ['settled', 'closed', 'expired'].includes(session.status)) return false;
  session.status = 'settled';
  session.closedAt = new Date();
  session.closeReason = 'Bill settled';
  await session.save();

  const table = await Table.findById(session.tableId);
  if (table) {
    if (String(table.currentSessionId) === String(session._id)) table.currentSessionId = null;
    table.status = 'needs_cleaning';
    await table.save();
    emitEvent('all', 'table:status', { tableId: table._id, status: table.status, tableName: table.tableName });
    if (table.activeQrToken) emitEvent(`table:${table.activeQrToken}`, 'session:settled', { sessionToken: session.sessionToken });
  }
  return true;
};

export const createRefund = async ({ orderId, amount, method, reason, user }) => {
  const order = await Order.findById(orderId);
  if (!order) throw new Error('Order not found');
  const refundAmount = round(amount);
  if (!(refundAmount > 0)) throw new Error('Refund amount must be greater than zero');
  if (!String(reason || '').trim()) throw new Error('A refund reason is required');
  if (refundAmount > order.paidAmount) throw new Error(`Refund (${refundAmount}) cannot exceed the amount paid (${order.paidAmount})`);

  const settings = (await RestaurantSettings.findOne()) || {};
  const needsApproval = user.role === 'cashier' && refundAmount > (settings.refundApprovalLimit ?? 1000);
  const shift = await Shift.findOne({ cashierId: user._id, status: 'open' });

  const payment = await Payment.create({
    orderId: order._id,
    orderNumber: order.orderNumber,
    type: 'refund',
    method: method || order.paymentMethod || 'cash',
    amount: refundAmount,
    status: needsApproval ? 'pending_approval' : 'completed',
    receivedBy: user.name,
    receivedById: user._id,
    shiftId: shift?._id,
    reason,
    approvedBy: needsApproval ? undefined : user.name,
    approvedAt: needsApproval ? undefined : new Date()
  });

  if (needsApproval) {
    emitEvent('role:manager', 'refund:approval-required', { paymentId: payment._id, orderNumber: order.orderNumber, amount: refundAmount });
    await logAudit({ user, action: 'REFUND_REQUESTED', entityType: 'Order', entityId: order._id, severity: 'warning', details: { amount: refundAmount, reason } });
    return { payment, order, pendingApproval: true };
  }
  const updated = await applyRefund(payment, order);
  await logAudit({ user, action: 'REFUND_COMPLETED', entityType: 'Order', entityId: order._id, severity: 'warning', details: { amount: refundAmount, reason } });
  return { payment, order: updated, pendingApproval: false };
};

const applyRefund = async (payment, order) => {
  const updated = await Order.findOneAndUpdate(
    { _id: order._id },
    { $inc: { paidAmount: -payment.amount, refundedAmount: payment.amount } },
    { new: true }
  );
  updated.paymentStatus = statusFor(updated);
  await updated.save();
  emitEvent('all', 'order:updated', updated);
  return updated;
};

export const decideRefund = async ({ paymentId, approve, user, note }) => {
  const payment = await Payment.findById(paymentId);
  if (!payment || payment.type !== 'refund') throw new Error('Refund request not found');
  if (payment.status !== 'pending_approval') throw new Error('This refund has already been processed');
  payment.approvedBy = user.name;
  payment.approvedAt = new Date();
  payment.status = approve ? 'completed' : 'rejected';
  if (note) payment.reason = `${payment.reason} | ${approve ? 'Approved' : 'Rejected'}: ${note}`;
  await payment.save();
  let order = await Order.findById(payment.orderId);
  if (approve) order = await applyRefund(payment, order);
  await logAudit({ user, action: approve ? 'REFUND_APPROVED' : 'REFUND_REJECTED', entityType: 'Order', entityId: payment.orderId, severity: 'warning', details: { amount: payment.amount } });
  return { payment, order };
};

/** Shift totals come from real tender records belonging to THIS cashier within THIS shift. */
export const computeShiftTotals = async (shift) => {
  const payments = await Payment.find({ shiftId: shift._id, status: 'completed' });
  const sum = (arr) => arr.reduce((s, p) => s + p.amount, 0);
  const cashSales = sum(payments.filter((p) => p.type === 'payment' && p.method === 'cash'));
  const cashRefunds = sum(payments.filter((p) => p.type === 'refund' && p.method === 'cash'));
  const cardSales = sum(payments.filter((p) => p.type === 'payment' && p.method === 'card'));
  const digitalSales = sum(payments.filter((p) => p.type === 'payment' && p.method === 'digital'));
  const orderCount = new Set(payments.filter((p) => p.type === 'payment').map((p) => String(p.orderId))).size;
  return { cashSales, cashRefunds, cardSales, digitalSales, orderCount, expectedCash: shift.openingCash + cashSales - cashRefunds };
};
