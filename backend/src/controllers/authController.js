import crypto from 'crypto';
import { User } from '../models/User.js';
import { generateToken } from '../middleware/auth.js';
import { sha256 } from '../utils/security.js';
import { logAudit } from '../utils/audit.js';

const ROLES = ['owner', 'manager', 'cashier', 'kitchen', 'waiter', 'rider'];
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

const safeUser = (u) => ({
  id: u._id, name: u.name, email: u.email, role: u.role, phone: u.phone,
  onShift: u.onShift, branchId: u.branchId, isActive: u.isActive, permissions: u.permissions, serviceZones: u.serviceZones
});

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ success: false, message: 'Please provide email and password' });

    const user = await User.findOne({ email: String(email).toLowerCase().trim() });
    const fail = async (message, status = 401) => {
      if (user) {
        user.failedLoginCount = (user.failedLoginCount || 0) + 1;
        if (user.failedLoginCount >= MAX_FAILED) {
          user.lockUntil = new Date(Date.now() + LOCK_MINUTES * 60000);
          user.failedLoginCount = 0;
        }
        await user.save();
      }
      await logAudit({ req, user: user || { name: String(email).slice(0, 80), role: 'unknown' }, action: 'LOGIN_FAILED', entityType: 'User', entityId: user?._id, severity: 'warning' });
      return res.status(status).json({ success: false, message });
    };

    if (user?.lockUntil && user.lockUntil > new Date()) {
      return res.status(423).json({ success: false, message: `Account temporarily locked after too many attempts. Try again in a few minutes.` });
    }
    if (!user || !(await user.comparePassword(password))) return fail('Invalid email or password');
    if (!user.isActive) return fail('This account has been deactivated', 403);

    user.failedLoginCount = 0;
    user.lockUntil = undefined;
    user.lastLoginAt = new Date();
    await user.save();

    await logAudit({ req, user, action: 'LOGIN_SUCCESS', entityType: 'User', entityId: user._id });
    return res.json({ success: true, token: generateToken(user._id), user: safeUser(user) });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getMe = async (req, res) => res.json({ success: true, user: req.user });

export const getUsers = async (req, res) => {
  try {
    const filter = {};
    if (req.query.role) filter.role = String(req.query.role);
    const users = await User.find(filter).select('-password -resetTokenHash').sort({ createdAt: -1 });
    return res.json({ success: true, users });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const createUser = async (req, res) => {
  try {
    const { name, email, password, role, phone, permissions, serviceZones } = req.body;
    if (!name || !email || !password) return res.status(400).json({ success: false, message: 'Name, email and password are required' });
    if (String(password).length < 8) return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
    if (role && !ROLES.includes(role)) return res.status(400).json({ success: false, message: 'Invalid role' });

    const existing = await User.findOne({ email: String(email).toLowerCase() });
    if (existing) return res.status(400).json({ success: false, message: 'User with this email already exists' });

    const user = await User.create({
      name, email: String(email).toLowerCase(), password, role: role || 'waiter', phone,
      permissions: permissions || [], serviceZones: serviceZones || []
    });
    await logAudit({ req, action: 'STAFF_CREATED', entityType: 'User', entityId: user._id, details: { email: user.email, role: user.role } });
    return res.status(201).json({ success: true, user: safeUser(user) });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const updateUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    const { name, phone, role, permissions, serviceZones, branchId, password } = req.body;

    if (role && role !== user.role) {
      if (!ROLES.includes(role)) return res.status(400).json({ success: false, message: 'Invalid role' });
      if (String(user._id) === String(req.user._id)) return res.status(400).json({ success: false, message: 'You cannot change your own role' });
      user.role = role;
    }
    if (name) user.name = name;
    if (phone !== undefined) user.phone = phone;
    if (permissions) user.permissions = permissions;
    if (serviceZones) user.serviceZones = serviceZones;
    if (branchId) user.branchId = branchId;
    if (password) {
      if (String(password).length < 8) return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
      user.password = password;
    }
    await user.save();
    await logAudit({ req, action: 'STAFF_UPDATED', entityType: 'User', entityId: user._id, details: { fields: Object.keys(req.body).filter((k) => k !== 'password'), passwordChanged: !!password } });
    return res.json({ success: true, user: safeUser(user) });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const setUserActive = async (req, res) => {
  try {
    const { isActive } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (String(user._id) === String(req.user._id)) return res.status(400).json({ success: false, message: 'You cannot deactivate your own account' });
    user.isActive = !!isActive;
    if (!user.isActive) user.onShift = false;
    await user.save();
    await logAudit({ req, action: user.isActive ? 'STAFF_REACTIVATED' : 'STAFF_DEACTIVATED', entityType: 'User', entityId: user._id, severity: 'warning', details: { email: user.email } });
    return res.json({ success: true, user: safeUser(user) });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// SECURITY FIX: users may toggle their own shift; only owner/manager may change anyone else's.
export const toggleUserShift = async (req, res) => {
  try {
    const isSelf = String(req.params.id) === String(req.user._id);
    if (!isSelf && !['owner', 'manager'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'You can only change your own shift status' });
    }
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (user.role === 'rider' && user.onShift && user.currentWorkload > 0) {
      return res.status(400).json({ success: false, message: 'Finish or hand over active deliveries before going off shift' });
    }
    user.onShift = !user.onShift;
    await user.save();
    await logAudit({ req, action: user.onShift ? 'SHIFT_ON' : 'SHIFT_OFF', entityType: 'User', entityId: user._id });
    return res.json({ success: true, user: safeUser(user) });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id);
    if (!(await user.comparePassword(currentPassword || ''))) return res.status(400).json({ success: false, message: 'Current password is incorrect' });
    if (String(newPassword || '').length < 8) return res.status(400).json({ success: false, message: 'New password must be at least 8 characters' });
    user.password = newPassword;
    await user.save();
    await logAudit({ req, action: 'PASSWORD_CHANGED', entityType: 'User', entityId: user._id });
    return res.json({ success: true, message: 'Password updated' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// Forgot / reset password. No email provider is configured, so in development the reset token is returned
// in the response and logged; in production wire the notification provider and remove the `devToken` field.
export const forgotPassword = async (req, res) => {
  const generic = { success: true, message: 'If that email exists, a reset link has been generated.' };
  try {
    const user = await User.findOne({ email: String(req.body.email || '').toLowerCase().trim() });
    if (!user || !user.isActive) return res.json(generic);
    const raw = crypto.randomBytes(24).toString('hex');
    user.resetTokenHash = sha256(raw);
    user.resetTokenExpires = new Date(Date.now() + 30 * 60000);
    await user.save();
    await logAudit({ req, user, action: 'PASSWORD_RESET_REQUESTED', entityType: 'User', entityId: user._id, severity: 'warning' });
    if (process.env.NODE_ENV !== 'production') {
      console.log(`Password reset token for ${user.email}: ${raw}`);
      return res.json({ ...generic, devToken: raw });
    }
    return res.json(generic);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { token, newPassword } = req.body;
    if (String(newPassword || '').length < 8) return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
    const user = await User.findOne({ resetTokenHash: sha256(token || ''), resetTokenExpires: { $gt: new Date() } });
    if (!user) return res.status(400).json({ success: false, message: 'Reset link is invalid or has expired' });
    user.password = newPassword;
    user.resetTokenHash = undefined;
    user.resetTokenExpires = undefined;
    user.failedLoginCount = 0;
    user.lockUntil = undefined;
    await user.save();
    await logAudit({ req, user, action: 'PASSWORD_RESET_COMPLETED', entityType: 'User', entityId: user._id, severity: 'warning' });
    return res.json({ success: true, message: 'Password has been reset. You can now sign in.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
