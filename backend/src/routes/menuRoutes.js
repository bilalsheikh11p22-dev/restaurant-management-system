import express from 'express';
import {
  getCategories,
  createCategory,
  getMenuItems,
  getMenuItemById,
  updateCategory,
  deleteCategory,
  deleteMenuItem,
  uploadMenuImage,
  createMenuItem,
  updateMenuItem,
  toggleItemAvailability
} from '../controllers/menuController.js';
import { protect, authorizeRoles, optionalAuth } from '../middleware/auth.js';

const router = express.Router();

// Public routes for customer browsing
router.get('/categories', optionalAuth, getCategories);
router.get('/items', optionalAuth, getMenuItems);
router.get('/items/:id', getMenuItemById);

// Protected routes for manager and owner
router.post('/categories', protect, authorizeRoles('owner', 'manager'), createCategory);
router.post('/items', protect, authorizeRoles('owner', 'manager'), createMenuItem);
router.patch('/items/:id', protect, authorizeRoles('owner', 'manager'), updateMenuItem);
router.patch('/categories/:id', protect, authorizeRoles('owner', 'manager'), updateCategory);
router.delete('/categories/:id', protect, authorizeRoles('owner', 'manager'), deleteCategory);
router.delete('/items/:id', protect, authorizeRoles('owner', 'manager'), deleteMenuItem);
router.post('/upload', protect, authorizeRoles('owner', 'manager'), uploadMenuImage);
router.patch('/items/:id/availability', protect, authorizeRoles('owner', 'manager', 'kitchen'), toggleItemAvailability);

export default router;
