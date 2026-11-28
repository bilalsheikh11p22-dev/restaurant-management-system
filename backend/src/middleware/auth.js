import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { User } from '../models/User.js';

// SECURITY: no hard-coded fallback secret. Production refuses to start without JWT_SECRET.
// In development a random ephemeral secret is generated (sessions reset on restart).
let JWT_SECRET = process.env.JWT_SECRET;
export const ensureJwtSecret = () => {
  JWT_SECRET = process.env.JWT_SECRET;
  if (!JWT_SECRET || JWT_SECRET.length < 24) {
    if (process.env.NODE_ENV === 'production') {
      console.error('FATAL: JWT_SECRET must be set (min 24 chars) in production.');
      process.exit(1);
    }
    JWT_SECRET = crypto.randomBytes(48).toString('hex');
    console.warn('JWT_SECRET not set - using a random development secret (logins reset on every restart).');
  }
};

const getSecret = () => {
  if (!JWT_SECRET) ensureJwtSecret();
  return JWT_SECRET;
};

export const verifyToken = (token) => jwt.verify(token, getSecret());

export const protect = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token) {
    return res.status(401).json({ success: false, message: 'Not authorized, no token provided' });
  }
  try {
    const decoded = verifyToken(token);
    const user = await User.findById(decoded.id).select('-password -resetTokenHash');
    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: 'User account is inactive or not found' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Token is invalid or expired' });
  }
};

/** Attaches req.user when a valid token is present, but never blocks. */
export const optionalAuth = async (req, res, next) => {
  try {
    const h = req.headers.authorization;
    if (h && h.startsWith('Bearer')) {
      const decoded = verifyToken(h.split(' ')[1]);
      const user = await User.findById(decoded.id).select('-password -resetTokenHash');
      if (user && user.isActive) req.user = user;
    }
  } catch (_) { /* ignore */ }
  next();
};

export const authorizeRoles = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: `Forbidden: Role '${req.user?.role}' is not authorized to access this resource`
    });
  }
  next();
};

export const generateToken = (userId) =>
  jwt.sign({ id: userId }, getSecret(), { expiresIn: process.env.JWT_EXPIRES_IN || '12h' });

/** Customer (website account) tokens use a different claim (`cid`) so they can never pass staff `protect`. */
export const generateCustomerToken = (customerId) =>
  jwt.sign({ cid: String(customerId), typ: 'customer' }, getSecret(), { expiresIn: process.env.CUSTOMER_JWT_EXPIRES_IN || '30d' });
