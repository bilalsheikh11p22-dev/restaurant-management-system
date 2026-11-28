import crypto from 'crypto';
import { Supplier } from '../models/Supplier.js';
import { PurchaseOrder } from '../models/PurchaseOrder.js';
import { Ingredient } from '../models/Ingredient.js';
import { RestaurantSettings } from '../models/RestaurantSettings.js';
import { applyPurchaseReceipt, applyPurchaseReturn } from '../services/inventoryService.js';
import { logAudit } from '../utils/audit.js';

const fail = (res, err, code = 400) => res.status(code).json({ success: false, message: err.message });
const r2 = (n) => Math.round(n * 100) / 100;
const poNumber = () => `PO-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomInt(1000, 9999)}`;

const outstanding = (po) => r2(po.receivedValue - po.returnedValue - po.paidTotal);
const decorate = (po) => ({ ...po.toObject(), outstanding: outstanding(po) });

// ---------- Suppliers ----------
export const listSuppliers = async (req, res) => {
  try {
    const filter = req.query.all === 'true' ? {} : { isActive: true };
    const suppliers = await Supplier.find(filter).sort({ name: 1 });
    return res.json({ success: true, suppliers });
  } catch (err) { return fail(res, err, 500); }
};

export const createSupplier = async (req, res) => {
  try {
    if (!String(req.body.name || '').trim()) return res.status(400).json({ success: false, message: 'Supplier name is required' });
    const { name, contactPerson, phone, email, address, paymentTermsDays, notes } = req.body;
    const supplier = await Supplier.create({ name, contactPerson, phone, email, address, paymentTermsDays, notes });
    await logAudit({ req, action: 'SUPPLIER_CREATED', entityType: 'Supplier', entityId: supplier._id, details: { name } });
    return res.status(201).json({ success: true, supplier });
  } catch (err) { return fail(res, err); }
};

export const updateSupplier = async (req, res) => {
  try {
    const allowed = ['name', 'contactPerson', 'phone', 'email', 'address', 'paymentTermsDays', 'notes', 'isActive'];
    const update = {};
    for (const k of allowed) if (req.body[k] !== undefined) update[k] = req.body[k];
    const supplier = await Supplier.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!supplier) return res.status(404).json({ success: false, message: 'Supplier not found' });
    await logAudit({ req, action: update.isActive === false ? 'SUPPLIER_DEACTIVATED' : 'SUPPLIER_UPDATED', entityType: 'Supplier', entityId: supplier._id });
    return res.json({ success: true, supplier });
  } catch (err) { return fail(res, err); }
};

// ---------- Purchase orders ----------
export const listPurchaseOrders = async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = String(req.query.status);
    if (req.query.supplierId) filter.supplierId = String(req.query.supplierId);
    const orders = await PurchaseOrder.find(filter).sort({ createdAt: -1 }).limit(200);
    return res.json({ success: true, orders: orders.map(decorate) });
  } catch (err) { return fail(res, err, 500); }
};

export const getPurchaseOrder = async (req, res) => {
  try {
    const po = await PurchaseOrder.findById(req.params.id);
    if (!po) return res.status(404).json({ success: false, message: 'Purchase order not found' });
    return res.json({ success: true, order: decorate(po) });
  } catch (err) { return fail(res, err, 500); }
};

export const createPurchaseOrder = async (req, res) => {
  try {
    const { supplierId, items, expectedDate, notes } = req.body;
    const supplier = await Supplier.findById(supplierId);
    if (!supplier || !supplier.isActive) return res.status(400).json({ success: false, message: 'Choose an active supplier' });
    if (!Array.isArray(items) || !items.length) return res.status(400).json({ success: false, message: 'Add at least one item' });

    const lines = [];
    for (const it of items) {
      const ing = await Ingredient.findById(it.ingredientId);
      if (!ing) return res.status(400).json({ success: false, message: 'Unknown ingredient in the list' });
      const qty = Number(it.qty);
      const unitCost = Number(it.unitCost ?? ing.unitCost);
      if (!(qty > 0) || !(unitCost >= 0)) return res.status(400).json({ success: false, message: `Check quantity and cost for ${ing.name}` });
      lines.push({ ingredientId: ing._id, name: ing.name, unit: ing.unit, qty, unitCost });
    }

    const settings = (await RestaurantSettings.findOne()) || {};
    const needsApproval = !!settings.purchaseApprovalRequired && !['owner'].includes(req.user.role);
    const po = await PurchaseOrder.create({
      poNumber: poNumber(), supplierId: supplier._id, supplierName: supplier.name,
      items: lines, expectedDate, notes,
      orderedTotal: r2(lines.reduce((s, l) => s + l.qty * l.unitCost, 0)),
      status: needsApproval ? 'pending_approval' : 'approved',
      createdBy: req.user.name,
      ...(needsApproval ? {} : { approvedBy: req.user.name, approvedAt: new Date() })
    });
    await logAudit({ req, action: 'PO_CREATED', entityType: 'PurchaseOrder', entityId: po._id, details: { poNumber: po.poNumber, total: po.orderedTotal, status: po.status } });
    return res.status(201).json({ success: true, order: decorate(po) });
  } catch (err) { return fail(res, err); }
};

export const approvePurchaseOrder = async (req, res) => {
  try {
    const po = await PurchaseOrder.findById(req.params.id);
    if (!po) return res.status(404).json({ success: false, message: 'Purchase order not found' });
    if (po.status !== 'pending_approval') return res.status(400).json({ success: false, message: 'This order is not waiting for approval' });
    if (req.body.approve === false) {
      po.status = 'cancelled';
    } else {
      po.status = 'approved';
      po.approvedBy = req.user.name;
      po.approvedAt = new Date();
    }
    await po.save();
    await logAudit({ req, action: req.body.approve === false ? 'PO_REJECTED' : 'PO_APPROVED', entityType: 'PurchaseOrder', entityId: po._id, details: { poNumber: po.poNumber } });
    return res.json({ success: true, order: decorate(po) });
  } catch (err) { return fail(res, err); }
};

export const cancelPurchaseOrder = async (req, res) => {
  try {
    const po = await PurchaseOrder.findById(req.params.id);
    if (!po) return res.status(404).json({ success: false, message: 'Purchase order not found' });
    if (po.receipts.length) return res.status(400).json({ success: false, message: 'Goods were already received - use a purchase return instead' });
    po.status = 'cancelled';
    await po.save();
    await logAudit({ req, action: 'PO_CANCELLED', entityType: 'PurchaseOrder', entityId: po._id });
    return res.json({ success: true, order: decorate(po) });
  } catch (err) { return fail(res, err); }
};

/** Receive goods - fully or partially. Updates stock, ledger and weighted-average cost. */
export const receiveGoods = async (req, res) => {
  try {
    const po = await PurchaseOrder.findById(req.params.id);
    if (!po) return res.status(404).json({ success: false, message: 'Purchase order not found' });
    if (!['approved', 'partially_received'].includes(po.status)) return res.status(400).json({ success: false, message: `Cannot receive goods for a ${po.status.replace('_', ' ')} order` });

    const lines = Array.isArray(req.body.lines) && req.body.lines.length
      ? req.body.lines
      : po.items.map((i) => ({ ingredientId: i.ingredientId, qty: i.qty - i.receivedQty }));

    const receiptLines = [];
    for (const l of lines) {
      const qty = Number(l.qty);
      if (!(qty > 0)) continue;
      const item = po.items.find((i) => String(i.ingredientId) === String(l.ingredientId));
      if (!item) return res.status(400).json({ success: false, message: 'An item is not part of this purchase order' });
      const open = item.qty - item.receivedQty;
      if (qty > open + 0.0001) return res.status(400).json({ success: false, message: `Only ${open} ${item.unit} of ${item.name} is still open on this order` });
      receiptLines.push({ item, qty, unitCost: Number(l.unitCost ?? item.unitCost) });
    }
    if (!receiptLines.length) return res.status(400).json({ success: false, message: 'Enter at least one received quantity' });

    for (const { item, qty, unitCost } of receiptLines) {
      await applyPurchaseReceipt({ ingredientId: item.ingredientId, qty, unitCost, poNumber: po.poNumber, createdBy: req.user.name });
      item.receivedQty += qty;
      po.receivedValue = r2(po.receivedValue + qty * unitCost);
    }
    po.receipts.push({
      receivedBy: req.user.name, note: req.body.note,
      lines: receiptLines.map(({ item, qty, unitCost }) => ({ ingredientId: item.ingredientId, name: item.name, qty, unitCost }))
    });
    po.status = po.items.every((i) => i.receivedQty >= i.qty - 0.0001) ? 'received' : 'partially_received';
    await po.save();
    await logAudit({ req, action: 'PO_GOODS_RECEIVED', entityType: 'PurchaseOrder', entityId: po._id, details: { poNumber: po.poNumber, status: po.status } });
    return res.json({ success: true, order: decorate(po) });
  } catch (err) { return fail(res, err); }
};

export const addInvoice = async (req, res) => {
  try {
    const po = await PurchaseOrder.findById(req.params.id);
    if (!po) return res.status(404).json({ success: false, message: 'Purchase order not found' });
    const amount = Number(req.body.amount);
    if (!req.body.invoiceNumber || !(amount > 0)) return res.status(400).json({ success: false, message: 'Invoice number and amount are required' });
    po.invoices.push({ invoiceNumber: req.body.invoiceNumber, amount, invoiceDate: req.body.invoiceDate || new Date(), note: req.body.note });
    await po.save();
    return res.status(201).json({ success: true, order: decorate(po) });
  } catch (err) { return fail(res, err); }
};

export const addSupplierPayment = async (req, res) => {
  try {
    const po = await PurchaseOrder.findById(req.params.id);
    if (!po) return res.status(404).json({ success: false, message: 'Purchase order not found' });
    const amount = Number(req.body.amount);
    if (!(amount > 0)) return res.status(400).json({ success: false, message: 'Enter a payment amount' });
    if (amount > outstanding(po) + 0.01) return res.status(400).json({ success: false, message: `Payment exceeds the outstanding balance (${outstanding(po)})` });
    po.payments.push({ amount, method: req.body.method || 'cash', paidBy: req.user.name, note: req.body.note });
    po.paidTotal = r2(po.paidTotal + amount);
    await po.save();
    await logAudit({ req, action: 'SUPPLIER_PAYMENT', entityType: 'PurchaseOrder', entityId: po._id, details: { poNumber: po.poNumber, amount } });
    return res.status(201).json({ success: true, order: decorate(po) });
  } catch (err) { return fail(res, err); }
};

export const addPurchaseReturn = async (req, res) => {
  try {
    const po = await PurchaseOrder.findById(req.params.id);
    if (!po) return res.status(404).json({ success: false, message: 'Purchase order not found' });
    const lines = req.body.lines;
    if (!Array.isArray(lines) || !lines.length) return res.status(400).json({ success: false, message: 'Choose items to return' });

    const done = [];
    let credit = 0;
    for (const l of lines) {
      const qty = Number(l.qty);
      const item = po.items.find((i) => String(i.ingredientId) === String(l.ingredientId));
      if (!item || !(qty > 0)) return res.status(400).json({ success: false, message: 'Invalid return line' });
      if (qty > item.receivedQty - item.returnedQty + 0.0001) return res.status(400).json({ success: false, message: `Cannot return more ${item.name} than was received` });
      await applyPurchaseReturn({ ingredientId: item.ingredientId, qty, unitCost: item.unitCost, poNumber: po.poNumber, reason: req.body.reason, createdBy: req.user.name });
      item.returnedQty += qty;
      credit += qty * item.unitCost;
      done.push({ ingredientId: item.ingredientId, name: item.name, qty, unitCost: item.unitCost });
    }
    po.returns.push({ returnedBy: req.user.name, reason: req.body.reason, creditAmount: r2(credit), lines: done });
    po.returnedValue = r2(po.returnedValue + credit);
    await po.save();
    await logAudit({ req, action: 'PURCHASE_RETURN', entityType: 'PurchaseOrder', entityId: po._id, details: { poNumber: po.poNumber, credit } });
    return res.status(201).json({ success: true, order: decorate(po) });
  } catch (err) { return fail(res, err); }
};

// ---------- Reports ----------
export const supplierReport = async (req, res) => {
  try {
    const orders = await PurchaseOrder.find({ status: { $ne: 'cancelled' } });
    const map = {};
    for (const po of orders) {
      const k = String(po.supplierId);
      map[k] = map[k] || { supplierId: po.supplierId, name: po.supplierName, orders: 0, purchased: 0, returned: 0, paid: 0, outstanding: 0 };
      map[k].orders += 1;
      map[k].purchased = r2(map[k].purchased + po.receivedValue);
      map[k].returned = r2(map[k].returned + po.returnedValue);
      map[k].paid = r2(map[k].paid + po.paidTotal);
      map[k].outstanding = r2(map[k].outstanding + outstanding(po));
    }
    const rows = Object.values(map).sort((a, b) => b.outstanding - a.outstanding);
    return res.json({ success: true, rows, totalOutstanding: r2(rows.reduce((s, r) => s + r.outstanding, 0)) });
  } catch (err) { return fail(res, err, 500); }
};

/** Stock valuation - weighted-average method (Ingredient.unitCost is the running average cost). */
export const stockValuation = async (req, res) => {
  try {
    const ingredients = await Ingredient.find().sort({ name: 1 });
    const rows = ingredients.map((i) => ({
      id: i._id, name: i.name, unit: i.unit, qty: i.currentQty, avgCost: r2(i.unitCost), value: r2(Math.max(0, i.currentQty) * i.unitCost)
    }));
    return res.json({ success: true, method: 'weighted_average', rows, totalValue: r2(rows.reduce((s, r) => s + r.value, 0)) });
  } catch (err) { return fail(res, err, 500); }
};
