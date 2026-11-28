import { Order } from '../models/Order.js';
import { emitEvent } from '../services/socketService.js';
import { attemptAutoAssignment } from '../services/deliveryService.js';

export const getKitchenTickets = async (req, res) => {
  try {
    const orders = await Order.find({
      orderStatus: { $in: ['submitted', 'accepted', 'preparing', 'ready'] }
    }).sort({ createdAt: 1 });

    return res.json({ success: true, tickets: orders });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const updateKitchenItemStatus = async (req, res) => {
  try {
    const { orderId, itemId } = req.params;
    const { status } = req.body; // 'queued' | 'accepted' | 'preparing' | 'ready' | 'served' | 'unavailable'

    const order = await Order.findById(orderId);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    const item = order.items.id(itemId);
    if (!item) return res.status(404).json({ success: false, message: 'Item not found in ticket' });

    item.kitchenStatus = status;

    // Check if all items are ready or preparing
    const allReady = order.items.every(i => i.kitchenStatus === 'ready' || i.kitchenStatus === 'served');
    const anyPreparing = order.items.some(i => i.kitchenStatus === 'preparing' || i.kitchenStatus === 'ready');

    if (allReady) {
      order.orderStatus = 'ready';
    } else if (anyPreparing) {
      order.orderStatus = 'preparing';
    }

    await order.save();

    // Real-time alerts
    if (allReady) {
      emitEvent('role:waiter', 'kitchen:ready', {
        orderId: order._id,
        orderNumber: order.orderNumber,
        tableName: order.tableName,
        orderType: order.orderType
      });
      emitEvent('role:cashier', 'kitchen:ready', {
        orderId: order._id,
        orderNumber: order.orderNumber
      });

      // If delivery order, trigger dispatch / rider assignment
      if (order.orderType === 'delivery' && !order.assignedRiderId) {
        await attemptAutoAssignment(order._id);
      }
    }

    emitEvent('all', 'order:updated', order);
    if (order.secureTrackingToken) {
      emitEvent(`order:${order.secureTrackingToken}`, 'order:updated', order);
    }

    return res.json({ success: true, order });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const markOrderReady = async (req, res) => {
  try {
    const { orderId } = req.params;
    const order = await Order.findById(orderId);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    order.items.forEach(i => {
      i.kitchenStatus = 'ready';
    });
    order.orderStatus = 'ready';
    await order.save();

    emitEvent('role:waiter', 'kitchen:ready', {
      orderId: order._id,
      orderNumber: order.orderNumber,
      tableName: order.tableName,
      orderType: order.orderType
    });
    emitEvent('role:cashier', 'kitchen:ready', {
      orderId: order._id,
      orderNumber: order.orderNumber
    });

    if (order.orderType === 'delivery' && !order.assignedRiderId) {
      await attemptAutoAssignment(order._id);
    }

    emitEvent('all', 'order:updated', order);
    if (order.secureTrackingToken) {
      emitEvent(`order:${order.secureTrackingToken}`, 'order:updated', order);
    }

    return res.json({ success: true, order });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
