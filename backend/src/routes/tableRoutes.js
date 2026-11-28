import express from 'express';
import { getTables, createTable, updateTable, regenerateQrToken, closeTableSession, getQrMenu, getQrBill, deleteTable } from '../controllers/tableController.js';
import { getQrSlip, payQrOnline, requestQrCash, listCashRequests, getSessionSlip, collectSessionPayment } from '../controllers/qrPaymentController.js';
import { protect, authorizeRoles } from '../middleware/auth.js';
import { rateLimit } from '../utils/security.js';

const router = express.Router();
const qrLimiter = rateLimit({ windowMs: 60_000, max: 60, keyPrefix: 'qr' });

// Public endpoints for the QR ordering site
router.get('/public/qr/:token/menu', qrLimiter, getQrMenu);
router.get('/public/qr/:token/bill', qrLimiter, getQrBill);

const payLimiter = rateLimit({ windowMs: 60_000, max: 12, keyPrefix: 'qrpay' });
router.get('/public/qr/:token/slip', qrLimiter, getQrSlip);
router.post('/public/qr/:token/pay-online', payLimiter, payQrOnline);
router.post('/public/qr/:token/pay-cash', payLimiter, requestQrCash);

// Dine-in table bills (cash requests from QR guests, cashier collection)
router.get('/table-sessions/cash-requests', protect, authorizeRoles('owner', 'manager', 'cashier', 'waiter'), listCashRequests);
router.get('/table-sessions/:id/slip', protect, authorizeRoles('owner', 'manager', 'cashier', 'waiter'), getSessionSlip);
router.post('/table-sessions/:id/collect', protect, authorizeRoles('owner', 'manager', 'cashier'), collectSessionPayment);

// Protected routes
router.get('/tables', protect, getTables);
router.post('/tables', protect, authorizeRoles('owner', 'manager'), createTable);
router.patch('/tables/:id', protect, authorizeRoles('owner', 'manager', 'waiter', 'cashier'), updateTable);
router.delete('/tables/:id', protect, authorizeRoles('owner', 'manager'), deleteTable);
router.post('/tables/:id/qr', protect, authorizeRoles('owner', 'manager'), regenerateQrToken);
router.post('/tables/:id/close-session', protect, authorizeRoles('owner', 'manager', 'cashier'), closeTableSession);

export default router;
