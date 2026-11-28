import express from 'express';
import {
  getActiveShift,
  openShift,
  closeShift,
  getExpenses,
  createExpense,
  getReservations,
  createReservation,
  updateReservationStatus,
  getReportsSummary,
  getSettings,
  updateSettings,
  getShiftHistory,
  updateExpense,
  deleteExpense,
  exportReport,
  listPayments,
  getAuditLogs,
  createPublicReservation
} from '../controllers/operationsController.js';
import { protect, authorizeRoles, optionalAuth } from '../middleware/auth.js';
import { rateLimit } from '../utils/security.js';

const router = express.Router();

// Shifts
router.get('/shifts/history', protect, authorizeRoles('cashier', 'manager', 'owner'), getShiftHistory);
router.get('/shifts/active', protect, authorizeRoles('cashier', 'manager', 'owner'), getActiveShift);
router.post('/shifts/open', protect, authorizeRoles('cashier', 'manager', 'owner'), openShift);
router.post('/shifts/close', protect, authorizeRoles('cashier', 'manager', 'owner'), closeShift);

// Expenses
router.get('/expenses', protect, authorizeRoles('owner', 'manager'), getExpenses);
router.post('/expenses', protect, authorizeRoles('owner', 'manager'), createExpense);
router.put('/expenses/:id', protect, authorizeRoles('owner', 'manager'), updateExpense);
router.delete('/expenses/:id', protect, authorizeRoles('owner'), deleteExpense);

// Reservations
router.get('/reservations', protect, authorizeRoles('owner', 'manager', 'cashier', 'waiter'), getReservations);
router.post('/reservations', protect, authorizeRoles('owner', 'manager', 'cashier', 'waiter'), createReservation);
router.patch('/reservations/:id', protect, authorizeRoles('owner', 'manager', 'cashier'), updateReservationStatus);

router.post('/public/reservations', rateLimit({ windowMs: 10 * 60_000, max: 5, keyPrefix: 'reserve' }), createPublicReservation);

// Reports
router.get('/reports/summary', protect, authorizeRoles('owner', 'manager'), getReportsSummary);
router.get('/reports/export', protect, authorizeRoles('owner', 'manager'), exportReport);
router.get('/payments', protect, authorizeRoles('owner', 'manager', 'cashier'), listPayments);
router.get('/audit-logs', protect, authorizeRoles('owner', 'manager'), getAuditLogs);

// Settings
router.get('/settings', optionalAuth, getSettings); // Public subset for websites, full set for staff
router.patch('/settings', protect, authorizeRoles('owner'), updateSettings);

export default router;
