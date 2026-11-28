import express from 'express';
import {
  getMyAssignments, respondToAssignment, updateRiderOrderStatus, getUnassignedDeliveries, getEligibleRiders,
  managerAssignRider, getAssignmentHistory, getDeliveryHistory, getCodQueue, recordCodHandover, reconcileCod, getDeliveryReport
} from '../controllers/deliveryController.js';
import { protect, authorizeRoles } from '../middleware/auth.js';

const router = express.Router();
const mgr = [protect, authorizeRoles('owner', 'manager')];

// Rider routes (ownership is enforced inside the service)
router.get('/delivery/my-assignments', protect, authorizeRoles('rider'), getMyAssignments);
router.post('/delivery/assignments/:assignmentId/respond', protect, authorizeRoles('rider'), respondToAssignment);
router.patch('/delivery/orders/:orderId/status', protect, authorizeRoles('rider', 'owner', 'manager'), updateRiderOrderStatus);

// Manager delivery routes
router.get('/manager/delivery/unassigned', ...mgr, getUnassignedDeliveries);
router.get('/manager/delivery/eligible-riders', ...mgr, getEligibleRiders);
router.get('/manager/delivery/history', ...mgr, getDeliveryHistory);
router.get('/manager/delivery/report', ...mgr, getDeliveryReport);
router.get('/manager/delivery/:orderId/assignments', ...mgr, getAssignmentHistory);
router.post('/manager/delivery/:orderId/assign', ...mgr, managerAssignRider);

// COD: collect (rider) → handover → reconcile (manager)
router.get('/manager/cod', ...mgr, getCodQueue);
router.post('/manager/cod/:orderId/handover', ...mgr, recordCodHandover);
router.post('/manager/cod/:orderId/reconcile', ...mgr, reconcileCod);

export default router;
