import express from 'express';
import { createServiceRequest, getServiceRequests, updateServiceRequestStatus } from '../controllers/serviceRequestController.js';
import { protect, authorizeRoles } from '../middleware/auth.js';
import { rateLimit } from '../utils/security.js';

const router = express.Router();

// Public: Customer calls waiter / requests bill from QR
router.post('/public/service-requests', rateLimit({ windowMs: 60_000, max: 15, keyPrefix: 'svc' }), createServiceRequest);

// Protected: Staff views and handles requests
router.get('/service-requests', protect, authorizeRoles('owner', 'manager', 'waiter', 'cashier'), getServiceRequests);
router.patch('/service-requests/:id/status', protect, authorizeRoles('owner', 'manager', 'waiter'), updateServiceRequestStatus);

export default router;
