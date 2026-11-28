import express from 'express';
import {
  listSuppliers, createSupplier, updateSupplier, listPurchaseOrders, getPurchaseOrder, createPurchaseOrder, approvePurchaseOrder,
  cancelPurchaseOrder, receiveGoods, addInvoice, addSupplierPayment, addPurchaseReturn, supplierReport, stockValuation
} from '../controllers/purchasingController.js';
import { protect, authorizeRoles } from '../middleware/auth.js';

const router = express.Router();
router.use(protect, authorizeRoles('owner', 'manager'));

router.get('/suppliers', listSuppliers);
router.post('/suppliers', createSupplier);
router.put('/suppliers/:id', updateSupplier);

router.get('/orders', listPurchaseOrders);
router.post('/orders', createPurchaseOrder);
router.get('/orders/:id', getPurchaseOrder);
router.post('/orders/:id/approval', authorizeRoles('owner', 'manager'), approvePurchaseOrder);
router.post('/orders/:id/cancel', cancelPurchaseOrder);
router.post('/orders/:id/receive', receiveGoods);
router.post('/orders/:id/invoices', addInvoice);
router.post('/orders/:id/payments', addSupplierPayment);
router.post('/orders/:id/returns', addPurchaseReturn);

router.get('/reports/suppliers', supplierReport);
router.get('/reports/valuation', stockValuation);

export default router;
