import express from 'express';
import {
  createPosOrder, createQrOrder, createWebsiteOrder, getOrders, getOrderById, updateOrderStatus,
  payOrder, cancelOrder, trackOrderPublic, refundOrder, approveRefund, getReceipt, getOrderPayments, quoteWebsiteOrder
} from '../controllers/orderController.js';
import { optionalCustomer } from '../controllers/customerController.js';
import { protect, authorizeRoles } from '../middleware/auth.js';
import { rateLimit } from '../utils/security.js';

const router = express.Router();
const publicWriteLimiter = rateLimit({ windowMs: 60_000, max: 12, keyPrefix: 'order', message: 'Too many orders from this device. Please wait a minute.' });
const trackLimiter = rateLimit({ windowMs: 60_000, max: 60, keyPrefix: 'track' });

// Public routes
router.post('/public/qr-orders', publicWriteLimiter, createQrOrder);
router.post('/public/website/quote', rateLimit({ windowMs: 60_000, max: 90, keyPrefix: 'quote' }), quoteWebsiteOrder);
router.post('/public/website/orders', publicWriteLimiter, optionalCustomer, createWebsiteOrder);
router.get('/public/orders/track/:trackingToken', trackLimiter, trackOrderPublic);

// Staff Protected routes
router.post('/orders', protect, authorizeRoles('owner', 'manager', 'cashier', 'waiter'), createPosOrder);
router.get('/orders', protect, getOrders);
router.get('/orders/:id', protect, getOrderById);
router.get('/orders/:id/payments', protect, authorizeRoles('owner', 'manager', 'cashier'), getOrderPayments);
router.get('/orders/:id/receipt', protect, authorizeRoles('owner', 'manager', 'cashier', 'waiter'), getReceipt);
router.get('/orders/:id/receipt.:format', protect, authorizeRoles('owner', 'manager', 'cashier', 'waiter'), getReceipt);
router.patch('/orders/:id/status', protect, authorizeRoles('owner', 'manager', 'cashier', 'kitchen', 'waiter'), updateOrderStatus);
router.post('/orders/:id/pay', protect, authorizeRoles('owner', 'manager', 'cashier'), payOrder);
router.post('/orders/:id/refund', protect, authorizeRoles('owner', 'manager', 'cashier'), refundOrder);
router.post('/payments/:paymentId/decision', protect, authorizeRoles('owner', 'manager'), approveRefund);
router.post('/orders/:id/cancel', protect, authorizeRoles('owner', 'manager'), cancelOrder);

export default router;
