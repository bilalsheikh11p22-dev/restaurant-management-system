import express from 'express';
import { login, getMe, getUsers, createUser, updateUser, setUserActive, toggleUserShift, changePassword, forgotPassword, resetPassword } from '../controllers/authController.js';
import { protect, authorizeRoles } from '../middleware/auth.js';
import { rateLimit } from '../utils/security.js';

const router = express.Router();
const authLimiter = rateLimit({ windowMs: 15 * 60_000, max: 20, keyPrefix: 'auth', message: 'Too many attempts. Please wait a few minutes.' });

router.post('/login', authLimiter, login);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);
router.get('/me', protect, getMe);
router.post('/change-password', protect, changePassword);

router.get('/users', protect, authorizeRoles('owner', 'manager'), getUsers);
router.post('/users', protect, authorizeRoles('owner'), createUser);
router.put('/users/:id', protect, authorizeRoles('owner'), updateUser);
router.patch('/users/:id/active', protect, authorizeRoles('owner'), setUserActive);
router.patch('/users/:id/shift', protect, toggleUserShift); // self, or owner/manager (checked in controller)

export default router;
