import express from 'express';
import {
  getKitchenTickets,
  updateKitchenItemStatus,
  markOrderReady
} from '../controllers/kitchenController.js';
import { protect, authorizeRoles } from '../middleware/auth.js';

const router = express.Router();

router.get('/tickets', protect, authorizeRoles('owner', 'manager', 'kitchen', 'cashier'), getKitchenTickets);
router.patch('/orders/:orderId/items/:itemId/status', protect, authorizeRoles('owner', 'manager', 'kitchen'), updateKitchenItemStatus);
router.patch('/orders/:orderId/ready', protect, authorizeRoles('owner', 'manager', 'kitchen'), markOrderReady);

export default router;
