import crypto from 'crypto';
import { User } from '../models/User.js';
import { Order } from '../models/Order.js';
import { DeliveryAssignment } from '../models/DeliveryAssignment.js';
import { RestaurantSettings } from '../models/RestaurantSettings.js';
import { emitEvent } from './socketService.js';
import { logAudit } from '../utils/audit.js';

const getSettings = async () => (await RestaurantSettings.findOne()) || {
  autoDeliveryAssignment: true, maxRiderActiveJobs: 3, deliveryAssignmentTimeoutSeconds: 45, maxAssignmentAttempts: 3
};

const releaseWorkload = async (riderId) => {
  if (!riderId) return;
  await User.updateOne({ _id: riderId, currentWorkload: { $gt: 0 } }, { $inc: { currentWorkload: -1 } });
};

const notifyTracking = (order, payload) => {
  if (order.secureTrackingToken) {
    emitEvent(`order:${order.secureTrackingToken}`, 'delivery:status-updated', {
      orderNumber: order.orderNumber,
      deliveryStatus: order.deliveryStatus,
      orderStatus: order.orderStatus,
      ...payload
    });
  }
};

const sendToManagerQueue = async (order, message) => {
  order.deliveryStatus = 'unassigned';
  order.assignedRiderId = undefined;
  await order.save();
  emitEvent('role:manager', 'delivery:assignment-required', { orderId: order._id, orderNumber: order.orderNumber, message });
  await logAudit({ action: 'DELIVERY_MOVED_TO_MANAGER_QUEUE', entityType: 'Order', entityId: order._id, details: { orderNumber: order.orderNumber, message } });
};

/** Riders that may be offered work: active, on shift, under capacity, in zone, not already tried for this order. */
export const findEligibleRiders = async (order, settings, excludeIds = []) => {
  const query = {
    role: 'rider',
    isActive: true,
    onShift: true,
    currentWorkload: { $lt: settings.maxRiderActiveJobs || 3 },
    _id: { $nin: excludeIds }
  };
  const riders = await User.find(query).sort({ currentWorkload: 1, updatedAt: 1 });
  return riders.filter((r) => !r.serviceZones?.length || r.serviceZones.includes(order.deliveryArea));
};

export const attemptAutoAssignment = async (orderId) => {
  const order = await Order.findById(orderId);
  if (!order || order.orderType !== 'delivery') return null;
  if (['cancelled', 'delivered', 'completed'].includes(order.orderStatus)) return null;

  const settings = await getSettings();

  if (!settings.autoDeliveryAssignment) {
    await sendToManagerQueue(order, 'Auto-assignment is disabled');
    return null;
  }

  const previous = await DeliveryAssignment.find({ orderId: order._id, assignmentMethod: 'AUTO' });
  const attemptNumber = previous.length + 1;
  if (attemptNumber > (settings.maxAssignmentAttempts || 3)) {
    await sendToManagerQueue(order, `No rider accepted after ${previous.length} attempts`);
    return null;
  }

  const triedRiders = previous.filter((a) => ['rejected', 'timed_out'].includes(a.status)).map((a) => a.riderId);
  const eligible = await findEligibleRiders(order, settings, triedRiders);
  if (!eligible.length) {
    await sendToManagerQueue(order, 'No eligible rider available');
    return null;
  }

  const rider = eligible[0];
  const timeoutSeconds = settings.deliveryAssignmentTimeoutSeconds || 45;
  const assignment = await DeliveryAssignment.create({
    orderId: order._id,
    riderId: rider._id,
    assignmentMethod: 'AUTO',
    status: 'offered',
    offeredAt: new Date(),
    timeoutAt: new Date(Date.now() + timeoutSeconds * 1000),
    attemptNumber
  });

  await User.updateOne({ _id: rider._id }, { $inc: { currentWorkload: 1 } });

  order.assignedRiderId = rider._id;
  order.deliveryAssignmentId = assignment._id;
  order.deliveryStatus = 'assigned';
  await order.save();

  emitEvent(`user:${rider._id}`, 'delivery:assignment-offered', {
    assignmentId: assignment._id,
    orderId: order._id,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    deliveryAddress: order.deliveryAddress,
    deliveryArea: order.deliveryArea,
    total: order.total,
    paymentMethod: order.paymentMethod,
    timeoutSeconds
  });
  emitEvent('role:manager', 'delivery:assignment-updated', {
    orderId: order._id, orderNumber: order.orderNumber, riderName: rider.name, method: 'AUTO', attemptNumber
  });
  await logAudit({
    action: 'DELIVERY_OFFERED', entityType: 'Order', entityId: order._id, user: { name: 'SYSTEM_AUTO', role: 'system' },
    details: { orderNumber: order.orderNumber, rider: rider.name, attemptNumber, method: 'AUTO' }
  });
  return assignment;
};

/** Called by the scheduler: expire offers that were not answered in time and retry with the next rider. */
export const processExpiredOffers = async () => {
  const expired = await DeliveryAssignment.find({ status: 'offered', timeoutAt: { $lte: new Date() } });
  for (const a of expired) {
    const claimed = await DeliveryAssignment.findOneAndUpdate(
      { _id: a._id, status: 'offered' },
      { $set: { status: 'timed_out', rejectedAt: new Date(), rejectionReason: 'No response (timeout)' } },
      { new: true }
    );
    if (!claimed) continue; // another tick handled it
    await releaseWorkload(a.riderId);
    await logAudit({
      action: 'DELIVERY_OFFER_TIMED_OUT', entityType: 'Order', entityId: a.orderId, user: { name: 'SYSTEM_SCHEDULER', role: 'system' },
      details: { riderId: a.riderId, attemptNumber: a.attemptNumber }
    });
    emitEvent(`user:${a.riderId}`, 'delivery:offer-expired', { assignmentId: a._id });
    emitEvent('role:manager', 'delivery:assignment-rejected', { assignmentId: a._id, reason: 'Timed out' });
    await attemptAutoAssignment(a.orderId);
  }
  return expired.length;
};

export const startDeliveryScheduler = (intervalMs = 5000) => {
  const timer = setInterval(() => {
    processExpiredOffers().catch((e) => console.error('Delivery scheduler error:', e.message));
  }, intervalMs);
  timer.unref();
  return timer;
};

export const manualAssignRider = async ({ orderId, riderId, actor, reason }) => {
  const order = await Order.findById(orderId);
  if (!order) throw new Error('Order not found');
  if (order.orderType !== 'delivery') throw new Error('Only delivery orders can be assigned to a rider');
  if (['delivered', 'cancelled', 'completed'].includes(order.orderStatus)) throw new Error('This order can no longer be assigned');
  if (['picked_up', 'out_for_delivery'].includes(order.deliveryStatus)) {
    throw new Error('Order is already out with a rider - reassignment is not allowed now');
  }

  const settings = await getSettings();
  const newRider = await User.findById(riderId);
  if (!newRider || newRider.role !== 'rider' || !newRider.isActive) throw new Error('Selected rider is invalid or inactive');
  if (!newRider.onShift) throw new Error('Selected rider is off shift');
  if (newRider.currentWorkload >= (settings.maxRiderActiveJobs || 3)) throw new Error('Selected rider is at full capacity');
  if (newRider.serviceZones?.length && !newRider.serviceZones.includes(order.deliveryArea)) {
    throw new Error(`Rider does not serve "${order.deliveryArea}"`);
  }

  const isReassignment = !!order.assignedRiderId;
  if (isReassignment && !String(reason || '').trim()) throw new Error('A reason is required to reassign an order');
  if (isReassignment && String(order.assignedRiderId) === String(riderId)) throw new Error('Order is already assigned to this rider');

  if (isReassignment) {
    await DeliveryAssignment.updateMany(
      { orderId: order._id, status: { $in: ['offered', 'assigned', 'accepted'] } },
      { $set: { status: 'reassigned', reassignmentReason: reason } }
    );
    await releaseWorkload(order.assignedRiderId);
    emitEvent(`user:${order.assignedRiderId}`, 'delivery:assignment-revoked', { orderId: order._id, orderNumber: order.orderNumber });
  }

  const attemptNumber = (await DeliveryAssignment.countDocuments({ orderId: order._id })) + 1;
  const assignment = await DeliveryAssignment.create({
    orderId: order._id,
    riderId: newRider._id,
    assignmentMethod: 'MANUAL',
    status: 'assigned',
    assignedBy: actor?.name || 'Manager',
    reassignmentReason: reason || 'Manual dispatch',
    attemptNumber
  });

  await User.updateOne({ _id: newRider._id }, { $inc: { currentWorkload: 1 } });

  order.assignedRiderId = newRider._id;
  order.deliveryAssignmentId = assignment._id;
  order.deliveryStatus = 'assigned';
  await order.save();

  emitEvent(`user:${newRider._id}`, 'delivery:assignment-offered', {
    assignmentId: assignment._id,
    orderId: order._id,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    deliveryAddress: order.deliveryAddress,
    deliveryArea: order.deliveryArea,
    total: order.total,
    paymentMethod: order.paymentMethod,
    manual: true
  });
  emitEvent('role:manager', 'delivery:assignment-updated', {
    orderId: order._id, orderNumber: order.orderNumber, riderName: newRider.name, method: 'MANUAL'
  });
  notifyTracking(order, { riderName: newRider.name });

  await logAudit({
    user: actor, action: isReassignment ? 'DELIVERY_REASSIGNED' : 'DELIVERY_MANUAL_ASSIGNED', entityType: 'Order', entityId: order._id,
    details: { orderNumber: order.orderNumber, rider: newRider.name, reason, attemptNumber }
  });
  return { order, assignment };
};

export const respondToOffer = async ({ assignmentId, riderId, accept, reason }) => {
  const assignment = await DeliveryAssignment.findById(assignmentId);
  if (!assignment) throw new Error('Assignment not found');

  // SECURITY FIX: the logged-in rider must be the rider this offer was made to.
  if (String(assignment.riderId) !== String(riderId)) {
    const err = new Error('This delivery offer was not assigned to you');
    err.status = 403;
    throw err;
  }
  if (!['offered', 'assigned'].includes(assignment.status)) throw new Error(`This offer is no longer open (${assignment.status})`);
  if (assignment.status === 'offered' && assignment.timeoutAt && assignment.timeoutAt < new Date()) {
    throw new Error('This offer has expired');
  }

  const order = await Order.findById(assignment.orderId);
  const rider = await User.findById(riderId);
  const now = new Date();
  const responseSeconds = Math.round((now - (assignment.offeredAt || assignment.createdAt)) / 1000);

  if (accept) {
    assignment.status = 'accepted';
    assignment.acceptedAt = now;
    assignment.respondedAt = now;
    assignment.responseSeconds = responseSeconds;
    await assignment.save();

    if (order) {
      order.deliveryStatus = 'accepted';
      await order.save();
      notifyTracking(order, { riderName: rider?.name });
    }
    emitEvent('role:manager', 'delivery:assignment-accepted', { assignmentId, orderNumber: order?.orderNumber, riderName: rider?.name });
    await logAudit({ user: rider, action: 'DELIVERY_ACCEPTED', entityType: 'Order', entityId: order?._id, details: { orderNumber: order?.orderNumber, responseSeconds } });
    return assignment;
  }

  assignment.status = 'rejected';
  assignment.rejectedAt = now;
  assignment.respondedAt = now;
  assignment.responseSeconds = responseSeconds;
  assignment.rejectionReason = reason || 'Declined by rider';
  await assignment.save();
  await releaseWorkload(riderId);

  emitEvent('role:manager', 'delivery:assignment-rejected', { assignmentId, orderNumber: order?.orderNumber, riderName: rider?.name, reason });
  await logAudit({ user: rider, action: 'DELIVERY_REJECTED', entityType: 'Order', entityId: order?._id, details: { orderNumber: order?.orderNumber, reason } });

  if (order) {
    order.assignedRiderId = undefined;
    order.deliveryStatus = 'unassigned';
    await order.save();
    // manual offers go back to the manager queue, auto offers retry the next rider
    if (assignment.assignmentMethod === 'AUTO') await attemptAutoAssignment(order._id);
    else await sendToManagerQueue(order, `${rider?.name} declined a manual assignment`);
  }
  return assignment;
};

const TRANSITIONS = {
  accepted: ['picked_up'],
  picked_up: ['out_for_delivery', 'failed'],
  out_for_delivery: ['delivered', 'failed'],
  failed: ['returned']
};

export const updateDeliveryStatus = async ({ orderId, user, newStatus, proofOfDelivery, collectedAmount, otp, failureReason }) => {
  const order = await Order.findById(orderId);
  if (!order) throw new Error('Order not found');
  if (order.orderType !== 'delivery') throw new Error('Not a delivery order');

  const isManager = ['owner', 'manager'].includes(user.role);
  // SECURITY FIX: a rider may only change the status of an order that is assigned to THEM.
  if (!isManager && String(order.assignedRiderId) !== String(user._id)) {
    const err = new Error('You are not the assigned rider for this order');
    err.status = 403;
    throw err;
  }

  const allowed = TRANSITIONS[order.deliveryStatus] || [];
  if (!allowed.includes(newStatus)) {
    throw new Error(`Invalid status change: ${order.deliveryStatus} → ${newStatus}`);
  }
  if (['picked_up', 'out_for_delivery'].includes(newStatus) && !['ready', 'out_for_delivery'].includes(order.orderStatus)) {
    throw new Error('Kitchen has not marked this order ready yet');
  }

  const settings = await getSettings();
  const riderId = order.assignedRiderId;

  if (newStatus === 'out_for_delivery') {
    order.orderStatus = 'out_for_delivery';
    if (settings.deliveryOtpRequired) order.deliveryOtp = String(crypto.randomInt(1000, 9999));
  }

  if (newStatus === 'delivered') {
    if (settings.deliveryOtpRequired && order.deliveryOtp && String(otp || '') !== order.deliveryOtp) {
      throw new Error('Incorrect delivery OTP');
    }
    order.orderStatus = 'delivered';
    order.deliveryOtp = undefined;
    if (order.paymentMethod === 'cod' && order.paymentStatus !== 'paid') {
      const amount = Number(collectedAmount);
      if (Number.isNaN(amount) || amount < 0) throw new Error('Enter the cash amount collected from the customer');
      // SETTLEMENT FIX: delivery does NOT reconcile COD. Cash is only recorded as collected by the rider;
      // handover and manager reconciliation are separate steps.
      order.set('cod.expectedAmount', order.total);
      order.set('cod.collectedAmount', amount);
      order.set('cod.collectedAt', new Date());
      order.set('cod.collectedBy', riderId);
      order.set('cod.status', 'collected');
      order.paymentStatus = 'cod_collected';
      order.codReconciled = false;
    }
    await releaseWorkload(riderId);
  }

  if (newStatus === 'failed' || newStatus === 'returned') {
    if (newStatus === 'failed') await releaseWorkload(riderId);
  }

  order.deliveryStatus = newStatus;
  await order.save();

  if (order.deliveryAssignmentId) {
    const a = await DeliveryAssignment.findById(order.deliveryAssignmentId);
    if (a) {
      a.status = newStatus;
      if (newStatus === 'picked_up') a.pickedUpAt = new Date();
      if (newStatus === 'delivered') a.deliveredAt = new Date();
      if (newStatus === 'failed') a.failureReason = failureReason || 'Delivery failed';
      if (proofOfDelivery) a.proofOfDelivery = proofOfDelivery;
      await a.save();
    }
  }

  emitEvent('role:manager', 'delivery:status-updated', { orderId: order._id, orderNumber: order.orderNumber, deliveryStatus: newStatus });
  emitEvent('role:cashier', 'delivery:status-updated', { orderId: order._id, orderNumber: order.orderNumber, deliveryStatus: newStatus });
  notifyTracking(order, { deliveryOtp: newStatus === 'out_for_delivery' ? order.deliveryOtp : undefined });

  await logAudit({
    user, action: `DELIVERY_${newStatus.toUpperCase()}`, entityType: 'Order', entityId: order._id,
    details: { orderNumber: order.orderNumber, collectedAmount, failureReason }
  });
  return order;
};

/** Called when an order is cancelled so rider capacity is freed. */
export const releaseOrderAssignment = async (order) => {
  if (!order.assignedRiderId) return;
  await DeliveryAssignment.updateMany(
    { orderId: order._id, status: { $in: ['offered', 'assigned', 'accepted', 'picked_up', 'out_for_delivery'] } },
    { $set: { status: 'cancelled' } }
  );
  await releaseWorkload(order.assignedRiderId);
  emitEvent(`user:${order.assignedRiderId}`, 'delivery:assignment-revoked', { orderId: order._id, orderNumber: order.orderNumber });
};
