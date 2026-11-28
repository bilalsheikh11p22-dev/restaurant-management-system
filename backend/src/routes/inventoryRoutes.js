import express from 'express';
import {
  getIngredients,
  createIngredient,
  getInventoryLedger,
  postStockAdjustment,
  postWastage,
  getLowStockAlerts,
  getRecipes,
  saveRecipe,
  updateIngredient,
  getInventoryReport
} from '../controllers/inventoryController.js';
import { protect, authorizeRoles } from '../middleware/auth.js';

const router = express.Router();

router.get('/ingredients', protect, authorizeRoles('owner', 'manager', 'kitchen'), getIngredients);
router.post('/ingredients', protect, authorizeRoles('owner', 'manager'), createIngredient);
router.put('/ingredients/:id', protect, authorizeRoles('owner', 'manager'), updateIngredient);
router.get('/report', protect, authorizeRoles('owner', 'manager'), getInventoryReport);
router.get('/ledger', protect, authorizeRoles('owner', 'manager'), getInventoryLedger);
router.post('/adjustments', protect, authorizeRoles('owner', 'manager'), postStockAdjustment);
router.post('/wastage', protect, authorizeRoles('owner', 'manager', 'kitchen'), postWastage);
router.get('/alerts', protect, authorizeRoles('owner', 'manager', 'kitchen'), getLowStockAlerts);

router.get('/recipes', protect, authorizeRoles('owner', 'manager', 'kitchen'), getRecipes);
router.post('/recipes', protect, authorizeRoles('owner', 'manager'), saveRecipe);

export default router;
