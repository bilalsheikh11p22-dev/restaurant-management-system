import express from 'express';
import { registerCustomer, loginCustomer, getCustomerMe, updateCustomerMe, getCustomerOrders, protectCustomer } from '../controllers/customerController.js';
import { rateLimit } from '../utils/security.js';

const router = express.Router();
const authLimiter = rateLimit({ windowMs: 15 * 60_000, max: 25, keyPrefix: 'custauth', message: 'Too many attempts. Please wait a few minutes.' });

router.post('/public/customer/register', authLimiter, registerCustomer);
router.post('/public/customer/login', authLimiter, loginCustomer);
router.get('/customer/me', protectCustomer, getCustomerMe);
router.patch('/customer/me', protectCustomer, updateCustomerMe);
router.get('/customer/orders', protectCustomer, getCustomerOrders);

export default router;
