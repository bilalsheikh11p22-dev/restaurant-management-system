import { Table } from '../models/Table.js';
import { TableSession } from '../models/TableSession.js';
import { MenuItem } from '../models/MenuItem.js';
import { Category } from '../models/Category.js';
import { Order } from '../models/Order.js';
import { ServiceRequest } from '../models/ServiceRequest.js';
import { emitEvent } from '../services/socketService.js';
import { generateQrToken, resolveQrToken, qrErrorResponse, getOrCreateSession, validateGuestSession } from '../services/qrService.js';
import { logAudit } from '../utils/audit.js';

export const getTables = async (req, res) => {
  try {
    const tables = await Table.find({ isActive: { $ne: false } })
      .populate('currentSessionId')
      .populate('assignedWaiterId', 'name phone')
      .sort({ tableName: 1 });
    return res.json({ success: true, tables });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const createTable = async (req, res) => {
  try {
    const { tableName, area, capacity } = req.body;
    if (!String(tableName || '').trim()) return res.status(400).json({ success: false, message: 'Table name / number is required' });
    if (await Table.exists({ tableName: String(tableName).trim(), isActive: { $ne: false } })) {
      return res.status(409).json({ success: false, message: `Table "${tableName}" already exists` });
    }
    const activeQrToken = generateQrToken();

    const table = await Table.create({
      tableName: String(tableName).trim(),
      area: area || 'Main Dining',
      capacity: capacity || 4,
      activeQrToken
    });

    await logAudit({ req, action: 'TABLE_CREATED', entityType: 'Table', entityId: table._id, details: { tableName: table.tableName } });
    return res.status(201).json({ success: true, table });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

const MANAGER_FIELDS = ['tableName', 'area', 'capacity', 'status', 'assignedWaiterId'];
const FLOOR_FIELDS = ['status'];
const TABLE_STATUSES = ['available', 'occupied', 'reserved', 'needs_cleaning'];

export const updateTable = async (req, res) => {
  try {
    const allowed = ['owner', 'manager'].includes(req.user.role) ? MANAGER_FIELDS : FLOOR_FIELDS;
    const update = {};
    for (const k of allowed) if (req.body[k] !== undefined) update[k] = req.body[k];
    if (!Object.keys(update).length) {
      return res.status(400).json({ success: false, message: 'No permitted fields to update' });
    }
    if (update.status && !TABLE_STATUSES.includes(update.status)) {
      return res.status(400).json({ success: false, message: 'Invalid table status' });
    }
    const table = await Table.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!table) return res.status(404).json({ success: false, message: 'Table not found' });
    emitEvent('all', 'table:status', { tableId: table._id, status: table.status, tableName: table.tableName });
    return res.json({ success: true, table });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const regenerateQrToken = async (req, res) => {
  try {
    const table = await Table.findById(req.params.id);
    if (!table) return res.status(404).json({ success: false, message: 'Table not found' });

    if (table.activeQrToken) table.revokedQrTokens.push(table.activeQrToken); // old printed codes now show "revoked"
    table.activeQrToken = generateQrToken();
    table.qrTokenIssuedAt = new Date();
    await table.save();
    await logAudit({ req, action: 'QR_TOKEN_REGENERATED', entityType: 'Table', entityId: table._id, severity: 'warning', details: { table: table.tableName } });

    return res.json({ success: true, table });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const closeTableSession = async (req, res) => {
  try {
    const table = await Table.findById(req.params.id);
    if (!table) return res.status(404).json({ success: false, message: 'Table not found' });

    if (table.currentSessionId) {
      const session = await TableSession.findById(table.currentSessionId);
      if (session) {
        session.status = 'closed';
        session.closedAt = new Date();
        session.closeReason = 'Closed by staff';
        await session.save();
      }
    }

    table.currentSessionId = null;
    table.status = 'needs_cleaning';
    await table.save();

    emitEvent('all', 'table:status', { tableId: table._id, status: table.status, tableName: table.tableName });

    return res.json({ success: true, message: 'Table session closed', table });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

const publicOrder = (o) => ({
  _id: o._id,
  orderNumber: o.orderNumber,
  orderStatus: o.orderStatus,
  createdAt: o.createdAt,
  items: o.items.map((i) => ({
    _id: i._id, menuItemId: i.menuItemId, name: i.name, qty: i.qty, variantName: i.variantName,
    selectedModifiers: i.selectedModifiers, notes: i.notes, itemTotal: i.itemTotal, kitchenStatus: i.kitchenStatus
  })),
  subtotal: o.subtotal, tax: o.tax, serviceCharge: o.serviceCharge, discount: o.discount, total: o.total,
  paymentStatus: o.paymentStatus, paidAmount: o.paidAmount
});

export const buildBill = (orders) => {
  const live = orders.filter((o) => o.orderStatus !== 'cancelled');
  const sum = (k) => live.reduce((s, o) => s + (o[k] || 0), 0);
  const total = sum('total');
  const paid = sum('paidAmount');
  return {
    orders: live.map(publicOrder),
    subtotal: sum('subtotal'),
    discount: sum('discount'),
    tax: sum('tax'),
    serviceCharge: sum('serviceCharge'),
    total,
    paid,
    due: Math.max(0, total - paid),
    paymentStatus: live.length && paid >= total ? 'paid' : paid > 0 ? 'partially_paid' : 'pending'
  };
};

// Public QR Menu validation and session start
export const getQrMenu = async (req, res) => {
  try {
    const resolved = await resolveQrToken(req.params.token);
    if (resolved.status !== 'ok') return qrErrorResponse(res, resolved.status);
    const table = resolved.table;

    // Guests with an existing session token resume it; everyone else joins/starts the table's live session.
    let session = null;
    if (req.query.sessionToken) {
      const check = await validateGuestSession(table, String(req.query.sessionToken));
      if (check.ok) session = check.session;
      // keep showing the paid slip ("PAYMENT SUCCESS") for 30 minutes after the bill was settled
      else if (check.session?.status === 'settled' && check.session.closedAt && Date.now() - new Date(check.session.closedAt).getTime() < 30 * 60000) session = check.session;
    }
    if (!session) session = await getOrCreateSession(table);

    const categories = await Category.find({ isActive: true }).sort({ displayOrder: 1, name: 1 });
    const menuItems = await MenuItem.find({ isAvailable: true }).sort({ name: 1 });
    const orders = await Order.find({ tableSessionId: session._id }).sort({ createdAt: -1 });
    const activeRequests = await ServiceRequest.find({
      tableSessionId: session._id,
      status: { $in: ['new', 'accepted', 'in_progress'] }
    }).select('requestType status note createdAt').sort({ createdAt: -1 });

    return res.json({
      success: true,
      table: { id: table._id, tableName: table.tableName, area: table.area, capacity: table.capacity },
      session: { id: session._id, sessionToken: session.sessionToken, status: session.status, openedAt: session.openedAt },
      categories,
      menuItems,
      activeOrders: orders.filter((o) => o.orderStatus !== 'cancelled').map(publicOrder),
      bill: buildBill(orders),
      activeRequests
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// Live bill for the guests' own table session only
export const getQrBill = async (req, res) => {
  try {
    const resolved = await resolveQrToken(req.params.token);
    if (resolved.status !== 'ok') return qrErrorResponse(res, resolved.status);
    const check = await validateGuestSession(resolved.table, String(req.query.sessionToken || ''));
    // a settled/expired session may still show its final bill; an unknown token for this table may not
    if (!check.session) return res.status(403).json({ success: false, errorCode: check.code, message: check.message });
    const session = check.session;
    const orders = await Order.find({ tableSessionId: session._id }).sort({ createdAt: 1 });
    return res.json({ success: true, sessionStatus: session.status, bill: buildBill(orders) });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// Retire a table (kept in history if it ever had orders). Its QR code stops working immediately.
export const deleteTable = async (req, res) => {
  try {
    const table = await Table.findById(req.params.id);
    if (!table) return res.status(404).json({ success: false, message: 'Table not found' });
    if (table.currentSessionId) {
      const s = await TableSession.findById(table.currentSessionId);
      if (s && !['closed', 'settled', 'expired'].includes(s.status)) {
        return res.status(400).json({ success: false, message: 'This table has an open session. Close it first.' });
      }
    }
    const hadOrders = await Order.exists({ tableId: table._id });
    if (hadOrders) {
      if (table.activeQrToken) table.revokedQrTokens.push(table.activeQrToken);
      table.activeQrToken = undefined;
      table.isActive = false;
      await table.save();
      await logAudit({ req, action: 'TABLE_RETIRED', entityType: 'Table', entityId: table._id, severity: 'warning' });
      return res.json({ success: true, retired: true, message: 'Table has order history, so it was retired and its QR code disabled.' });
    }
    await Table.deleteOne({ _id: table._id });
    await logAudit({ req, action: 'TABLE_DELETED', entityType: 'Table', entityId: table._id, severity: 'warning' });
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
