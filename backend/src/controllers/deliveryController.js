import { Order } from '../models/Order.js';
import { User } from '../models/User.js';
import { Payment } from '../models/Payment.js';
import { DeliveryAssignment } from '../models/DeliveryAssignment.js';
import { RestaurantSettings } from '../models/RestaurantSettings.js';
import { respondToOffer, updateDeliveryStatus, manualAssignRider } from '../services/deliveryService.js';
import { emitEvent } from '../services/socketService.js';
import { logAudit } from '../utils/audit.js';

const RIDER_FIELDS = '-secureTrackingToken';
const forRider = (o) => { const x = o.toObject(); x.otpRequired = !!x.deliveryOtp; delete x.deliveryOtp; return x; };

export const getMyAssignments = async (req, res) => {
  try {
    const riderId = req.user._id;
    const activeOrders = await Order.find({
      assignedRiderId: riderId,
      orderStatus: { $in: ['accepted', 'preparing', 'ready', 'out_for_delivery'] },
      deliveryStatus: { $in: ['assigned', 'accepted', 'picked_up', 'out_for_delivery'] }
    }).select(RIDER_FIELDS).sort({ createdAt: -1 });

    const completedOrders = await Order.find({ assignedRiderId: riderId, deliveryStatus: { $in: ['delivered', 'failed', 'returned'] } })
      .select(RIDER_FIELDS).sort({ updatedAt: -1 }).limit(30);

    const pendingOffers = await DeliveryAssignment.find({ riderId, status: { $in: ['offered', 'assigned'] } })
      .populate('orderId', 'orderNumber customerName deliveryAddress deliveryArea total paymentMethod')
      .sort({ createdAt: -1 });

    // cash collected but not yet handed over to the manager
    const cashInHand = completedOrders
      .filter((o) => o.cod?.status === 'collected')
      .reduce((s, o) => s + (o.cod.collectedAmount || 0), 0);

    return res.json({ success: true, activeOrders: activeOrders.map(forRider), completedOrders: completedOrders.map(forRider), pendingOffers, cashInHand });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const respondToAssignment = async (req, res) => {
  try {
    const { accept, reason } = req.body;
    const assignment = await respondToOffer({ assignmentId: req.params.assignmentId, riderId: req.user._id, accept: !!accept, reason });
    return res.json({ success: true, assignment });
  } catch (err) {
    return res.status(err.status || 400).json({ success: false, message: err.message });
  }
};

export const updateRiderOrderStatus = async (req, res) => {
  try {
    const { newStatus, proofOfDelivery, collectedAmount, otp, failureReason } = req.body;
    const order = await updateDeliveryStatus({ orderId: req.params.orderId, user: req.user, newStatus, proofOfDelivery, collectedAmount, otp, failureReason });
    return res.json({ success: true, order });
  } catch (err) {
    return res.status(err.status || 400).json({ success: false, message: err.message });
  }
};

// ---- Manager endpoints ----
export const getUnassignedDeliveries = async (req, res) => {
  try {
    const orders = await Order.find({
      orderType: 'delivery',
      deliveryStatus: 'unassigned',
      orderStatus: { $nin: ['delivered', 'cancelled', 'completed'] }
    }).select(RIDER_FIELDS + ' -deliveryOtp').sort({ createdAt: -1 });
    return res.json({ success: true, orders });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getEligibleRiders = async (req, res) => {
  try {
    const settings = (await RestaurantSettings.findOne()) || {};
    const riders = await User.find({ role: 'rider', isActive: true }).select('-password -resetTokenHash').sort({ onShift: -1, currentWorkload: 1 });
    const max = settings.maxRiderActiveJobs || 3;
    return res.json({
      success: true,
      riders: riders.map((r) => ({ ...r.toObject(), eligible: r.onShift && r.currentWorkload < max, capacity: max }))
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const managerAssignRider = async (req, res) => {
  try {
    const { riderId, reason } = req.body;
    const result = await manualAssignRider({ orderId: req.params.orderId, riderId, actor: req.user, reason });
    return res.json({ success: true, result });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const getAssignmentHistory = async (req, res) => {
  try {
    const history = await DeliveryAssignment.find({ orderId: req.params.orderId }).populate('riderId', 'name').sort({ createdAt: 1 });
    return res.json({ success: true, history });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getDeliveryHistory = async (req, res) => {
  try {
    const orders = await Order.find({ orderType: 'delivery', deliveryStatus: { $in: ['delivered', 'failed', 'returned'] } })
      .select(RIDER_FIELDS).populate('assignedRiderId', 'name').sort({ updatedAt: -1 }).limit(200);
    return res.json({ success: true, orders });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---- COD: collection (rider) → handover (manager receives cash) → reconciliation (manager closes) ----
export const getCodQueue = async (req, res) => {
  try {
    const filter = { orderType: 'delivery', paymentMethod: 'cod', 'cod.status': { $in: ['collected', 'handed_over', 'discrepancy'] } };
    const orders = await Order.find(filter).select(RIDER_FIELDS).populate('cod.collectedBy', 'name').sort({ 'cod.collectedAt': -1 });
    const outstanding = orders.filter((o) => ['collected', 'handed_over'].includes(o.cod.status)).reduce((s, o) => s + (o.cod.collectedAmount || 0), 0);
    return res.json({ success: true, orders, outstanding });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const recordCodHandover = async (req, res) => {
  try {
    const order = await Order.findById(req.params.orderId);
    if (!order || order.paymentMethod !== 'cod') return res.status(404).json({ success: false, message: 'COD order not found' });
    if (order.cod?.status !== 'collected') return res.status(400).json({ success: false, message: 'Rider has not collected cash for this order yet' });
    const amount = Number(req.body.amount);
    if (Number.isNaN(amount) || amount < 0) return res.status(400).json({ success: false, message: 'Enter the amount handed over by the rider' });
    order.cod.handedOverAmount = amount;
    order.cod.handedOverAt = new Date();
    order.cod.receivedBy = req.user.name;
    order.cod.status = 'handed_over';
    await order.save();
    await logAudit({ req, action: 'COD_HANDOVER_RECORDED', entityType: 'Order', entityId: order._id, details: { orderNumber: order.orderNumber, amount, collected: order.cod.collectedAmount } });
    return res.json({ success: true, order });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const reconcileCod = async (req, res) => {
  try {
    const order = await Order.findById(req.params.orderId);
    if (!order || order.paymentMethod !== 'cod') return res.status(404).json({ success: false, message: 'COD order not found' });
    if (order.cod?.status !== 'handed_over') return res.status(400).json({ success: false, message: 'Record the rider cash handover first' });

    const expected = order.total;
    const received = order.cod.handedOverAmount;
    const discrepancy = received - expected;
    order.cod.discrepancy = discrepancy;
    order.cod.discrepancyNote = req.body.note;
    order.cod.reconciledAt = new Date();
    order.cod.reconciledBy = req.user.name;

    if (discrepancy !== 0 && !String(req.body.note || '').trim()) {
      return res.status(400).json({ success: false, message: `Cash is ${discrepancy < 0 ? 'short' : 'over'} by ${Math.abs(discrepancy)}. A note is required to reconcile.` });
    }

    order.cod.status = discrepancy === 0 ? 'reconciled' : 'discrepancy';
    order.codReconciled = true;
    order.paidAmount = Math.min(order.total, received);
    order.paymentStatus = received >= order.total ? 'paid' : 'partially_paid';
    await order.save();

    await Payment.create({
      orderId: order._id, orderNumber: order.orderNumber, type: 'payment', method: 'cod', amount: order.paidAmount, tendered: received,
      status: 'completed', receivedBy: req.user.name, receivedById: req.user._id, reason: discrepancy ? `Discrepancy ${discrepancy}: ${req.body.note}` : undefined
    });
    await logAudit({ req, action: 'COD_RECONCILED', entityType: 'Order', entityId: order._id, severity: discrepancy ? 'warning' : 'info', details: { orderNumber: order.orderNumber, expected, received, discrepancy } });
    emitEvent('all', 'order:updated', order);
    return res.json({ success: true, order });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---- Delivery reports ----
export const getDeliveryReport = async (req, res) => {
  try {
    const days = Math.min(Number(req.query.days) || 30, 365);
    const since = new Date(Date.now() - days * 86400000);
    const settings = (await RestaurantSettings.findOne()) || { zones: [] };

    const orders = await Order.find({ orderType: 'delivery', createdAt: { $gte: since } }).populate('assignedRiderId', 'name');
    const assignments = await DeliveryAssignment.find({ createdAt: { $gte: since } }).populate('riderId', 'name');

    const delivered = orders.filter((o) => o.deliveryStatus === 'delivered');
    const failed = orders.filter((o) => ['failed', 'returned'].includes(o.deliveryStatus));
    const cancelled = orders.filter((o) => o.orderStatus === 'cancelled');

    const durations = [];
    let onTime = 0;
    for (const o of delivered) {
      const a = assignments.find((x) => String(x.orderId) === String(o._id) && x.deliveredAt);
      const end = a?.deliveredAt || o.updatedAt;
      const mins = (new Date(end) - new Date(o.createdAt)) / 60000;
      durations.push(mins);
      const zone = settings.zones?.find((z) => z.name === o.deliveryArea);
      if (mins <= (zone?.estimatedMinutes || 45) + 10) onTime += 1;
    }
    const avg = (arr) => (arr.length ? Math.round((arr.reduce((s, n) => s + n, 0) / arr.length) * 10) / 10 : 0);
    const responseTimes = assignments.filter((a) => a.responseSeconds != null).map((a) => a.responseSeconds);

    const perRider = {};
    for (const o of delivered) {
      const name = o.assignedRiderId?.name || 'Unknown';
      perRider[name] = perRider[name] || { name, delivered: 0, failed: 0, cod: 0 };
      perRider[name].delivered += 1;
      if (o.cod?.collectedAmount) perRider[name].cod += o.cod.collectedAmount;
    }
    for (const o of failed) {
      const name = o.assignedRiderId?.name || 'Unknown';
      perRider[name] = perRider[name] || { name, delivered: 0, failed: 0, cod: 0 };
      perRider[name].failed += 1;
    }

    return res.json({
      success: true,
      report: {
        periodDays: days,
        totalDeliveryOrders: orders.length,
        completed: delivered.length,
        failedAttempts: failed.length,
        cancellations: cancelled.length,
        avgDeliveryMinutes: avg(durations),
        avgAssignmentResponseSeconds: avg(responseTimes),
        onTimeRatePercent: delivered.length ? Math.round((onTime / delivered.length) * 100) : 0,
        autoAssigned: assignments.filter((a) => a.assignmentMethod === 'AUTO').length,
        manualAssigned: assignments.filter((a) => a.assignmentMethod === 'MANUAL').length,
        timeouts: assignments.filter((a) => a.status === 'timed_out').length,
        rejections: assignments.filter((a) => a.status === 'rejected').length,
        riders: Object.values(perRider).sort((a, b) => b.delivered - a.delivered)
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
