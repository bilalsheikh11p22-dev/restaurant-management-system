import { Customer } from '../models/Customer.js';
import { Order } from '../models/Order.js';
import { generateCustomerToken, verifyToken } from '../middleware/auth.js';

const PHONE_RE = /^[+\d][\d\s\-()]{6,19}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

const safe = (c) => ({ id: c._id, name: c.name, email: c.email, phone: c.phone, address: c.address, area: c.area });

/** Customer JWT middleware. Staff tokens carry `id`, customer tokens carry `cid`, so they are never interchangeable. */
export const protectCustomer = async (req, res, next) => {
  try {
    const h = req.headers.authorization || '';
    if (!h.startsWith('Bearer ')) return res.status(401).json({ success: false, message: 'Please sign in first' });
    const decoded = verifyToken(h.split(' ')[1]);
    if (decoded.typ !== 'customer' || !decoded.cid) return res.status(401).json({ success: false, message: 'Please sign in first' });
    const customer = await Customer.findById(decoded.cid).select('-password');
    if (!customer || !customer.isActive) return res.status(401).json({ success: false, message: 'Account not found' });
    req.customer = customer;
    return next();
  } catch (_) {
    return res.status(401).json({ success: false, message: 'Session expired. Please sign in again.' });
  }
};

/** Attaches req.customer when a valid customer token is present; never blocks guest checkout. */
export const optionalCustomer = async (req, res, next) => {
  try {
    const h = req.headers.authorization || '';
    if (h.startsWith('Bearer ')) {
      const decoded = verifyToken(h.split(' ')[1]);
      if (decoded.typ === 'customer' && decoded.cid) {
        const c = await Customer.findById(decoded.cid).select('-password');
        if (c?.isActive) req.customer = c;
      }
    }
  } catch (_) { /* guest */ }
  next();
};

export const registerCustomer = async (req, res) => {
  try {
    const { name, email, phone, password, address, area } = req.body;
    if (!String(name || '').trim()) return res.status(400).json({ success: false, message: 'Please enter your name' });
    if (!email && !phone) return res.status(400).json({ success: false, message: 'Enter an email or a phone number' });
    if (email && !EMAIL_RE.test(String(email).trim())) return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    if (phone && !PHONE_RE.test(String(phone).trim())) return res.status(400).json({ success: false, message: 'Enter a valid phone number' });
    if (String(password || '').length < 8) return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });

    const dupe = await Customer.findOne({ $or: [email ? { email: String(email).toLowerCase().trim() } : null, phone ? { phone: String(phone).trim() } : null].filter(Boolean) });
    if (dupe) return res.status(400).json({ success: false, message: 'An account with this email or phone already exists. Please sign in.' });

    const c = await Customer.create({
      name: String(name).trim().slice(0, 80),
      email: email ? String(email).toLowerCase().trim() : undefined,
      phone: phone ? String(phone).trim() : undefined,
      password,
      address: String(address || '').slice(0, 300),
      area: String(area || '').slice(0, 80)
    });
    return res.status(201).json({ success: true, token: generateCustomerToken(c._id), customer: safe(c) });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const loginCustomer = async (req, res) => {
  try {
    const id = String(req.body.identifier || req.body.email || req.body.phone || '').trim();
    const { password } = req.body;
    if (!id || !password) return res.status(400).json({ success: false, message: 'Enter your email/phone and password' });
    const c = await Customer.findOne(id.includes('@') ? { email: id.toLowerCase() } : { phone: id });
    if (c?.lockUntil && c.lockUntil > new Date()) return res.status(423).json({ success: false, message: 'Too many attempts. Please try again in a few minutes.' });
    if (!c || !(await c.comparePassword(password))) {
      if (c) {
        c.failedLoginCount = (c.failedLoginCount || 0) + 1;
        if (c.failedLoginCount >= MAX_FAILED) { c.lockUntil = new Date(Date.now() + LOCK_MINUTES * 60000); c.failedLoginCount = 0; }
        await c.save();
      }
      return res.status(401).json({ success: false, message: 'Invalid email/phone or password' });
    }
    if (!c.isActive) return res.status(403).json({ success: false, message: 'This account has been deactivated' });
    c.failedLoginCount = 0; c.lockUntil = undefined; c.lastLoginAt = new Date();
    await c.save();
    return res.json({ success: true, token: generateCustomerToken(c._id), customer: safe(c) });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getCustomerMe = async (req, res) => res.json({ success: true, customer: safe(req.customer) });

export const updateCustomerMe = async (req, res) => {
  try {
    const { name, address, area } = req.body;
    if (name) req.customer.name = String(name).trim().slice(0, 80);
    if (address !== undefined) req.customer.address = String(address).slice(0, 300);
    if (area !== undefined) req.customer.area = String(area).slice(0, 80);
    await req.customer.save();
    return res.json({ success: true, customer: safe(req.customer) });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getCustomerOrders = async (req, res) => {
  try {
    const orders = await Order.find({ customerId: req.customer._id }).sort({ createdAt: -1 }).limit(50);
    return res.json({
      success: true,
      orders: orders.map((o) => ({
        orderNumber: o.orderNumber, total: o.total, orderStatus: o.orderStatus, deliveryStatus: o.deliveryStatus,
        paymentMethod: o.paymentMethod, paymentStatus: o.paymentStatus, createdAt: o.createdAt,
        items: o.items.map((i) => ({ name: i.name, qty: i.qty }))
      }))
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
