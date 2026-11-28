import crypto from 'crypto';
import { Order } from '../models/Order.js';
import { Table } from '../models/Table.js';
import { TableSession } from '../models/TableSession.js';
import { Payment } from '../models/Payment.js';
import { RestaurantSettings } from '../models/RestaurantSettings.js';
import { calculateOrderTotals, getSettingsOrDefault } from '../services/pricingService.js';
import { deductRecipeStock, reverseRecipeStock } from '../services/inventoryService.js';
import { attemptAutoAssignment, releaseOrderAssignment } from '../services/deliveryService.js';
import { recordPayment, createRefund, decideRefund, settleSessionIfPaid } from '../services/paymentService.js';
import { resolveQrToken, qrErrorResponse, getOrCreateSession, validateGuestSession } from '../services/qrService.js';
import { buildReceiptLines, renderReceiptPdf } from '../services/receiptService.js';
import { emitEvent } from '../services/socketService.js';
import { newPublicToken, sha256, isWithinBusinessHours } from '../utils/security.js';
import { logAudit } from '../utils/audit.js';

const generateOrderNumber = () => {
  const d = new Date();
  const dateStr = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `ORD-${dateStr}-${crypto.randomInt(10000, 99999)}`;
};

const PHONE_RE = /^[+\d][\d\s\-()]{6,19}$/;

const broadcastNewOrder = (order, extra = []) => {
  emitEvent('role:kitchen', 'order:new', order);
  emitEvent('role:cashier', 'order:new', order);
  emitEvent('role:manager', 'order:new', order);
  emitEvent('role:owner', 'order:new', order);
  extra.forEach((t) => emitEvent(t, 'order:new', order));
};

/** Customer-safe projection (no internal staff names, no rider phone leakage beyond what delivery needs). */
const publicOrderView = (order) => ({
  orderNumber: order.orderNumber,
  orderSource: order.orderSource,
  orderType: order.orderType,
  tableName: order.tableName,
  orderStatus: order.orderStatus,
  deliveryStatus: order.deliveryStatus,
  customerName: order.customerName,
  deliveryAddress: order.deliveryAddress,
  deliveryArea: order.deliveryArea,
  items: order.items.map((i) => ({
    _id: i._id, menuItemId: i.menuItemId, name: i.name, qty: i.qty, variantName: i.variantName,
    selectedModifiers: i.selectedModifiers, notes: i.notes, itemTotal: i.itemTotal, kitchenStatus: i.kitchenStatus
  })),
  subtotal: order.subtotal, discount: order.discount, tax: order.tax, serviceCharge: order.serviceCharge,
  deliveryFee: order.deliveryFee, total: order.total,
  paymentMethod: order.paymentMethod, paymentStatus: order.paymentStatus, paidAmount: order.paidAmount,
  createdAt: order.createdAt
});

// 1. POS Order creation (Dine-in, Takeaway, Delivery)
export const createPosOrder = async (req, res) => {
  try {
    const { orderType, tableId, customerName, customerPhone, deliveryAddress, deliveryArea, deliveryInstructions, items, paymentMethod } = req.body;
    let { discountAmount } = req.body;

    if (!['dine_in', 'takeaway', 'delivery'].includes(orderType)) {
      return res.status(400).json({ success: false, message: 'Invalid order type' });
    }
    if (!items || !items.length) return res.status(400).json({ success: false, message: 'Cart items cannot be empty' });
    if (orderType === 'delivery' && (!customerName || !customerPhone || !deliveryAddress)) {
      return res.status(400).json({ success: false, message: 'Delivery orders need customer name, phone and address' });
    }

    let table = null;
    let tableSession = null;
    let tableName = '';

    if (orderType === 'dine_in') {
      if (!tableId) return res.status(400).json({ success: false, message: 'Table is required for dine-in orders' });
      table = await Table.findById(tableId);
      if (!table) return res.status(404).json({ success: false, message: 'Table not found' });
      tableName = table.tableName;
      tableSession = await getOrCreateSession(table, 'POS_CASHIER');
    }

    const settings = await getSettingsOrDefault();
    // discount guard: cashiers/waiters are capped, managers/owners are not
    const totals0 = await calculateOrderTotals({ items, orderType, deliveryArea, discountAmount: 0, enforceZone: orderType === 'delivery' });
    discountAmount = Number(discountAmount || 0);
    if (discountAmount > 0 && !['owner', 'manager'].includes(req.user.role)) {
      const maxDiscount = (totals0.subtotal * (settings.maxCashierDiscountPercent ?? 10)) / 100;
      if (discountAmount > maxDiscount) {
        return res.status(403).json({ success: false, message: `Discounts above ${settings.maxCashierDiscountPercent ?? 10}% need manager approval` });
      }
    }

    const { verifiedItems, subtotal, discount, tax, serviceCharge, deliveryFee, total } =
      await calculateOrderTotals({ items, orderType, deliveryArea, discountAmount, enforceZone: orderType === 'delivery' });

    const { raw: trackingRaw, hash: trackingHash } = newPublicToken();

    const order = await Order.create({
      orderNumber: generateOrderNumber(),
      orderSource: 'POS',
      orderType,
      tableId: table?._id,
      tableName,
      tableSessionId: tableSession?._id,
      customerName, customerPhone, deliveryAddress, deliveryArea, deliveryInstructions,
      secureTrackingToken: trackingHash,
      items: verifiedItems,
      subtotal, discount, tax, serviceCharge, deliveryFee, total,
      paymentMethod: orderType === 'delivery' && paymentMethod === 'cod' ? 'cod' : (paymentMethod || 'cash'),
      paymentStatus: 'pending',
      orderStatus: 'accepted',
      cod: orderType === 'delivery' && paymentMethod === 'cod' ? { expectedAmount: total, status: 'pending' } : undefined,
      createdBy: req.user?.name || 'Cashier'
    });

    try {
      await deductRecipeStock(order);
    } catch (stockErr) {
      await Order.deleteOne({ _id: order._id });
      return res.status(409).json({ success: false, message: stockErr.message });
    }

    if (orderType === 'delivery') await attemptAutoAssignment(order._id);

    broadcastNewOrder(order, table?.assignedWaiterId ? [`user:${table.assignedWaiterId}`] : []);
    await logAudit({ req, action: 'ORDER_CREATED', entityType: 'Order', entityId: order._id, details: { orderNumber: order.orderNumber, source: 'POS', total } });

    return res.status(201).json({ success: true, order, trackingToken: orderType === 'delivery' ? trackingRaw : undefined });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

// 2. Customer QR Table Order creation
export const createQrOrder = async (req, res) => {
  try {
    const { qrToken, sessionToken, items } = req.body;
    if (!qrToken || !items?.length) return res.status(400).json({ success: false, message: 'Invalid QR session or empty items' });

    const resolved = await resolveQrToken(qrToken);
    if (resolved.status !== 'ok') return qrErrorResponse(res, resolved.status);
    const table = resolved.table;

    const check = await validateGuestSession(table, sessionToken);
    if (!check.ok) return res.status(410).json({ success: false, errorCode: check.code, message: check.message });
    const session = check.session;
    if (['bill_requested'].includes(session.status)) { session.status = 'active'; await session.save(); }

    const { verifiedItems, subtotal, discount, tax, serviceCharge, total } =
      await calculateOrderTotals({ items, orderType: 'dine_in' });

    const order = await Order.create({
      orderNumber: generateOrderNumber(),
      orderSource: 'QR',
      orderType: 'dine_in',
      tableId: table._id,
      tableName: table.tableName,
      tableSessionId: session._id,
      items: verifiedItems,
      subtotal, discount, tax, serviceCharge, deliveryFee: 0, total,
      paymentMethod: 'cash',
      paymentStatus: 'pending',
      orderStatus: 'submitted',
      createdBy: `Guest @ Table ${table.tableName}`
    });

    try {
      await deductRecipeStock(order);
    } catch (stockErr) {
      await Order.deleteOne({ _id: order._id });
      return res.status(409).json({ success: false, message: 'Sorry, one of the items just ran out. Please adjust your order.' });
    }

    broadcastNewOrder(order);
    emitEvent(`table:${qrToken}`, 'order:new', publicOrderView(order));
    return res.status(201).json({ success: true, order: publicOrderView(order) });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

// 3. Public Customer Home Delivery Order creation
export const createWebsiteOrder = async (req, res) => {
  try {
    if (!req.customer) {
      return res.status(401).json({ success: false, errorCode: 'LOGIN_REQUIRED', message: 'Please sign in to confirm your order.' });
    }
    const { customerName, customerPhone, deliveryAddress, deliveryArea, deliveryInstructions, paymentMethod, items } = req.body;

    if (!String(customerName || '').trim() || !String(customerPhone || '').trim() || !String(deliveryAddress || '').trim()) {
      return res.status(400).json({ success: false, message: 'Please provide your name, phone number and delivery address' });
    }
    if (!PHONE_RE.test(String(customerPhone).trim())) {
      return res.status(400).json({ success: false, message: 'Please enter a valid phone number' });
    }
    if (!deliveryArea) return res.status(400).json({ success: false, message: 'Please choose your delivery area' });
    if (!items?.length) return res.status(400).json({ success: false, message: 'Order items cannot be empty' });

    const settings = await getSettingsOrDefault();
    if (settings.isOnlineOrderingOpen === false) {
      return res.status(403).json({ success: false, errorCode: 'ONLINE_ORDERING_PAUSED', message: 'Online ordering is temporarily paused. Please try again soon.' });
    }
    if (!isWithinBusinessHours(settings.openingTime, settings.closingTime, settings.timezone)) {
      return res.status(403).json({ success: false, errorCode: 'CLOSED', message: `We are closed right now. Online orders are accepted between ${settings.openingTime} and ${settings.closingTime}.` });
    }

    const method = paymentMethod === 'digital' ? 'digital' : 'cod';
    if (method === 'digital' && settings.onlinePaymentEnabled === false) {
      return res.status(400).json({ success: false, message: 'Online payment is currently unavailable. Please choose Cash on Delivery.' });
    }

    const { verifiedItems, subtotal, discount, tax, deliveryFee, total, zone } =
      await calculateOrderTotals({ items, orderType: 'delivery', deliveryArea, enforceZone: true });

    const minOrder = zone?.minOrderAmount ?? settings.minOrderAmount ?? 0;
    if (subtotal < minOrder) {
      return res.status(400).json({ success: false, errorCode: 'MIN_ORDER', message: `Minimum order for ${deliveryArea} is ${settings.currencySymbol || 'Rs.'} ${minOrder}. Add a little more to continue.` });
    }

    const { raw: trackingRaw, hash: trackingHash } = newPublicToken();

    const order = await Order.create({
      orderNumber: generateOrderNumber(),
      orderSource: 'WEBSITE',
      orderType: 'delivery',
      customerId: req.customer?._id,
      customerName: String(customerName).trim().slice(0, 80),
      customerPhone: String(customerPhone).trim(),
      deliveryAddress: String(deliveryAddress).trim().slice(0, 300),
      deliveryArea,
      deliveryInstructions: String(deliveryInstructions || '').slice(0, 300),
      secureTrackingToken: trackingHash,
      items: verifiedItems,
      subtotal, discount, tax, serviceCharge: 0, deliveryFee, total,
      paymentMethod: method,
      paymentStatus: 'pending',
      orderStatus: 'accepted',
      deliveryStatus: 'unassigned',
      cod: method === 'cod' ? { expectedAmount: total, status: 'pending' } : undefined,
      createdBy: 'ONLINE_CUSTOMER'
    });

    try {
      await deductRecipeStock(order);
    } catch (stockErr) {
      await Order.deleteOne({ _id: order._id });
      return res.status(409).json({ success: false, message: 'Sorry, an item in your cart just sold out. Please review your cart.' });
    }

    // Simulated online gateway (replace with real provider integration when enabled)
    if (method === 'digital') {
      await Payment.create({
        orderId: order._id, orderNumber: order.orderNumber, type: 'payment', method: 'digital', amount: total,
        tendered: total, status: 'completed', receivedBy: 'ONLINE_GATEWAY', transactionRef: `SIM-${crypto.randomBytes(5).toString('hex').toUpperCase()}`
      });
      order.paidAmount = total;
      order.paymentStatus = 'paid';
      await order.save();
    }

    await attemptAutoAssignment(order._id);
    broadcastNewOrder(order);
    await logAudit({ req, action: 'ORDER_CREATED', entityType: 'Order', entityId: order._id, details: { orderNumber: order.orderNumber, source: 'WEBSITE', total } });

    return res.status(201).json({
      success: true,
      orderNumber: order.orderNumber,
      secureTrackingToken: trackingRaw, // shown ONCE - only its hash is stored
      order: publicOrderView(order)
    });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

// 4. Orders list - scoped by role
const scopeFilterForRole = (user) => {
  switch (user.role) {
    case 'owner':
    case 'manager':
    case 'cashier':
      return {};
    case 'kitchen':
      return { orderStatus: { $in: ['submitted', 'accepted', 'preparing', 'ready'] } };
    case 'waiter':
      return { orderType: 'dine_in' };
    case 'rider':
      return { assignedRiderId: user._id };
    default:
      return { _id: null };
  }
};

export const getOrders = async (req, res) => {
  try {
    const { status, orderType, orderSource, tableId, search, date } = req.query;
    const filter = { ...scopeFilterForRole(req.user) };

    if (status && !filter.orderStatus) filter.orderStatus = String(status);
    if (orderType && !filter.orderType) filter.orderType = String(orderType);
    if (orderSource) filter.orderSource = String(orderSource);
    if (tableId) filter.tableId = String(tableId);
    if (search) {
      const rx = String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 50);
      filter.$or = [
        { orderNumber: { $regex: rx, $options: 'i' } },
        { customerName: { $regex: rx, $options: 'i' } },
        { customerPhone: { $regex: rx, $options: 'i' } }
      ];
    }
    if (date) {
      const start = new Date(date); start.setHours(0, 0, 0, 0);
      const end = new Date(date); end.setHours(23, 59, 59, 999);
      filter.createdAt = { $gte: start, $lte: end };
    }

    const orders = await Order.find(filter)
      .select('-secureTrackingToken -deliveryOtp')
      .populate('tableId', 'tableName area')
      .populate('assignedRiderId', 'name phone')
      .sort({ createdAt: -1 })
      .limit(500);

    return res.json({ success: true, orders });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getOrderById = async (req, res) => {
  try {
    const filter = { _id: req.params.id, ...scopeFilterForRole(req.user) };
    const order = await Order.findOne(filter)
      .select('-secureTrackingToken -deliveryOtp')
      .populate('tableId')
      .populate('assignedRiderId', 'name phone');
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    const payments = await Payment.find({ orderId: order._id }).sort({ createdAt: 1 });
    return res.json({ success: true, order, payments });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// 5. Update order status - role + transition validated
const NEXT = {
  submitted: ['accepted'],
  accepted: ['preparing', 'ready'],
  preparing: ['ready'],
  ready: ['served', 'completed'],
  served: ['completed'],
  out_for_delivery: ['delivered'],
  delivered: ['completed']
};
const ROLE_CAN_SET = {
  owner: ['accepted', 'preparing', 'ready', 'served', 'completed', 'delivered'],
  manager: ['accepted', 'preparing', 'ready', 'served', 'completed', 'delivered'],
  cashier: ['accepted', 'served', 'completed'],
  kitchen: ['accepted', 'preparing', 'ready'],
  waiter: ['served']
};

export const updateOrderStatus = async (req, res) => {
  try {
    const { orderStatus } = req.body;
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    if (!ROLE_CAN_SET[req.user.role]?.includes(orderStatus)) {
      return res.status(403).json({ success: false, message: `Role '${req.user.role}' cannot set status '${orderStatus}'` });
    }
    if (!NEXT[order.orderStatus]?.includes(orderStatus)) {
      return res.status(400).json({ success: false, message: `Invalid status change: ${order.orderStatus} → ${orderStatus}` });
    }
    if (order.orderType === 'delivery' && ['served'].includes(orderStatus)) {
      return res.status(400).json({ success: false, message: 'Delivery orders are completed by the rider workflow' });
    }

    order.orderStatus = orderStatus;
    if (orderStatus === 'served') order.items.forEach((i) => { i.kitchenStatus = 'served'; });
    await order.save();

    emitEvent('all', 'order:updated', order);
    if (order.secureTrackingToken) emitEvent(`order:${order.secureTrackingToken}`, 'order:updated', publicOrderView(order));
    if (order.orderSource === 'QR') {
      const table = await Table.findById(order.tableId);
      if (table?.activeQrToken) emitEvent(`table:${table.activeQrToken}`, 'order:updated', publicOrderView(order));
    }
    return res.json({ success: true, order });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// 6. Record payment (supports split tenders)
export const payOrder = async (req, res) => {
  try {
    const { amountPaid, paymentMethod, tenders } = req.body;
    const list = Array.isArray(tenders) && tenders.length
      ? tenders
      : [{ method: paymentMethod || 'cash', amount: amountPaid }];
    const result = await recordPayment({ orderId: req.params.id, tenders: list, user: req.user });
    return res.json({ success: true, order: result.order, payments: result.payments, changeDue: result.changeDue });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const refundOrder = async (req, res) => {
  try {
    const { amount, method, reason } = req.body;
    const result = await createRefund({ orderId: req.params.id, amount, method, reason, user: req.user });
    return res.status(201).json({ success: true, ...result });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const approveRefund = async (req, res) => {
  try {
    const { approve = true, note } = req.body;
    const result = await decideRefund({ paymentId: req.params.paymentId, approve: !!approve, user: req.user, note });
    return res.json({ success: true, ...result });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

// 7. Cancel order and reverse stock
export const cancelOrder = async (req, res) => {
  try {
    const { reason } = req.body;
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    if (['cancelled', 'completed', 'delivered'].includes(order.orderStatus)) {
      return res.status(400).json({ success: false, message: `A ${order.orderStatus} order cannot be cancelled` });
    }
    if (order.paidAmount > 0) {
      return res.status(400).json({ success: false, message: 'Refund the payment first, then cancel the order' });
    }

    order.orderStatus = 'cancelled';
    order.cancellationReason = reason || 'Cancelled by staff';
    await order.save();

    await reverseRecipeStock(order, reason);
    await releaseOrderAssignment(order);
    if (order.tableSessionId) await settleSessionIfPaid(order);

    emitEvent('all', 'order:updated', order);
    if (order.secureTrackingToken) emitEvent(`order:${order.secureTrackingToken}`, 'order:updated', publicOrderView(order));
    await logAudit({ req, action: 'ORDER_CANCELLED', entityType: 'Order', entityId: order._id, severity: 'warning', details: { orderNumber: order.orderNumber, reason } });
    return res.json({ success: true, message: 'Order cancelled and inventory reversed', order });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// 8. Public Track Order via secure unguessable tracking token (hash compared)
export const trackOrderPublic = async (req, res) => {
  try {
    const order = await Order.findOne({ secureTrackingToken: sha256(req.params.trackingToken) })
      .populate('assignedRiderId', 'name phone');
    if (!order) return res.status(404).json({ success: false, message: 'Order tracking link not found or expired' });

    const settings = await getSettingsOrDefault();
    const zone = settings.zones?.find((z) => z.name === order.deliveryArea);
    return res.json({
      success: true,
      order: {
        ...publicOrderView(order),
        estimatedMinutes: zone?.estimatedMinutes,
        deliveryOtp: order.deliveryStatus === 'out_for_delivery' ? order.deliveryOtp : undefined,
        rider: order.assignedRiderId && ['accepted', 'picked_up', 'out_for_delivery'].includes(order.deliveryStatus)
          ? { name: order.assignedRiderId.name, phone: order.assignedRiderId.phone } : null
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// 9. Receipts (print + PDF)
export const getReceipt = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    const payments = await Payment.find({ orderId: order._id }).sort({ createdAt: 1 });
    const settings = (await RestaurantSettings.findOne()) || {};
    const lines = buildReceiptLines(order, settings, payments);
    if (req.params.format === 'pdf') {
      const pdf = renderReceiptPdf(lines, order.paymentStatus === 'paid' ? 'PAYMENT SUCCESS' : '');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="receipt-${order.orderNumber}.pdf"`);
      return res.send(pdf);
    }
    return res.json({ success: true, receipt: { lines: lines.map((l) => l.t), order, payments, settings: { name: settings.name, address: settings.address, phone: settings.phone, currencySymbol: settings.currencySymbol, taxPercent: settings.taxPercent } } });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getOrderPayments = async (req, res) => {
  try {
    const payments = await Payment.find({ orderId: req.params.id }).sort({ createdAt: 1 });
    return res.json({ success: true, payments });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// Public price quote for the cart - the website never calculates money itself.
export const quoteWebsiteOrder = async (req, res) => {
  try {
    const { items, deliveryArea } = req.body;
    const settings = await getSettingsOrDefault();
    const open = settings.isOnlineOrderingOpen !== false &&
      isWithinBusinessHours(settings.openingTime, settings.closingTime, settings.timezone);
    const t = await calculateOrderTotals({ items, orderType: 'delivery', deliveryArea, enforceZone: !!deliveryArea });
    const zone = deliveryArea ? t.zone : null;
    const minOrder = zone?.minOrderAmount ?? settings.minOrderAmount ?? 0;
    return res.json({
      success: true,
      quote: {
        items: t.verifiedItems.map((i) => ({ menuItemId: i.menuItemId, name: i.name, qty: i.qty, itemTotal: i.itemTotal })),
        subtotal: t.subtotal, tax: t.tax, deliveryFee: deliveryArea ? t.deliveryFee : null, total: t.total,
        minOrderAmount: minOrder, minOrderMet: t.subtotal >= minOrder,
        estimatedMinutes: zone?.estimatedMinutes,
        orderingOpen: open,
        openingTime: settings.openingTime, closingTime: settings.closingTime
      }
    });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};
