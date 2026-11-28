import { Category } from '../models/Category.js';
import { MenuItem } from '../models/MenuItem.js';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { UPLOAD_DIR } from './reviewController.js';
import { logAudit } from '../utils/audit.js';

const ITEM_FIELDS = ['name', 'categoryId', 'description', 'image', 'basePrice', 'variants', 'modifiers', 'isAvailable', 'isFeatured',
  'allergenInfo', 'prepTimeMinutes', 'isVegetarian', 'spiceLevel', 'calories', 'isArchived'];
const pickItem = (body) => {
  const out = {};
  for (const k of ITEM_FIELDS) if (body[k] !== undefined) out[k] = body[k];
  if (out.basePrice !== undefined && (Number.isNaN(Number(out.basePrice)) || Number(out.basePrice) < 0)) throw new Error('Price must be a positive number');
  return out;
};

export const getCategories = async (req, res) => {
  try {
    const filter = req.query.all === 'true' && req.user ? {} : { isActive: true };
    const categories = await Category.find(filter).sort({ displayOrder: 1, name: 1 });
    return res.json({ success: true, categories });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const createCategory = async (req, res) => {
  try {
    const { name, slug, displayOrder, image, isActive } = req.body;
    if (!String(name || '').trim()) return res.status(400).json({ success: false, message: 'Category name is required' });
    const category = await Category.create({ name: String(name).trim(), slug, displayOrder, image, isActive });
    await logAudit({ req, action: 'CATEGORY_CREATED', entityType: 'Category', entityId: category._id, details: { name } });
    return res.status(201).json({ success: true, category });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getMenuItems = async (req, res) => {
  try {
    const { categoryId, isAvailable, featured, search } = req.query;
    const filter = {};
    if (!(req.user && req.query.all === 'true')) filter.isArchived = { $ne: true };
    if (categoryId) filter.categoryId = categoryId;
    if (isAvailable !== undefined) filter.isAvailable = isAvailable === 'true';
    if (featured !== undefined) filter.isFeatured = featured === 'true';
    if (search) {
      filter.name = { $regex: String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 60), $options: 'i' };
    }

    const items = await MenuItem.find(filter)
      .populate('categoryId', 'name')
      .sort({ createdAt: -1 });

    return res.json({ success: true, items });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getMenuItemById = async (req, res) => {
  try {
    const item = await MenuItem.findById(req.params.id).populate('categoryId', 'name');
    if (!item) return res.status(404).json({ success: false, message: 'Dish not found' });
    return res.json({ success: true, item });
  } catch (err) {
    return res.status(404).json({ success: false, message: 'Dish not found' });
  }
};

export const createMenuItem = async (req, res) => {
  try {
    const item = await MenuItem.create(pickItem(req.body));
    await logAudit({ req, action: 'MENU_ITEM_CREATED', entityType: 'MenuItem', entityId: item._id, details: { name: item.name } });
    return res.status(201).json({ success: true, item });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const updateMenuItem = async (req, res) => {
  try {
    const item = await MenuItem.findByIdAndUpdate(req.params.id, pickItem(req.body), { new: true, runValidators: true });
    if (!item) return res.status(404).json({ success: false, message: 'Item not found' });
    await logAudit({ req, action: 'MENU_ITEM_UPDATED', entityType: 'MenuItem', entityId: item._id, details: { name: item.name } });
    return res.json({ success: true, item });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const toggleItemAvailability = async (req, res) => {
  try {
    const item = await MenuItem.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: 'Item not found' });
    item.isAvailable = !item.isAvailable;
    await item.save();
    return res.json({ success: true, item });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const updateCategory = async (req, res) => {
  try {
    const update = {};
    for (const k of ['name', 'slug', 'displayOrder', 'image', 'isActive']) if (req.body[k] !== undefined) update[k] = req.body[k];
    const category = await Category.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
    await logAudit({ req, action: 'CATEGORY_UPDATED', entityType: 'Category', entityId: category._id, details: update });
    return res.json({ success: true, category });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const deleteCategory = async (req, res) => {
  try {
    const used = await MenuItem.countDocuments({ categoryId: req.params.id });
    if (used > 0) {
      // keep history safe: hide instead of deleting a category that still has dishes
      const c = await Category.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
      return res.json({ success: true, category: c, hidden: true, message: `Category has ${used} dish(es), so it was hidden instead of deleted.` });
    }
    await Category.findByIdAndDelete(req.params.id);
    await logAudit({ req, action: 'CATEGORY_DELETED', entityType: 'Category', entityId: req.params.id, severity: 'warning' });
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const deleteMenuItem = async (req, res) => {
  try {
    // Dishes appear on past orders and reviews, so they are retired (unavailable) rather than erased.
    const item = await MenuItem.findByIdAndUpdate(req.params.id, { isAvailable: false, isFeatured: false, isArchived: true }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: 'Item not found' });
    await logAudit({ req, action: 'MENU_ITEM_RETIRED', entityType: 'MenuItem', entityId: item._id, details: { name: item.name } });
    return res.json({ success: true, item });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// Menu / category photos: base64 data-URL, JPG/PNG/WEBP only, magic-byte checked, max 2 MB.
const MENU_DIR = path.join(UPLOAD_DIR, 'menu');
const MAGIC = { 'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8, 'image/png': (b) => b[0] === 0x89 && b[1] === 0x50, 'image/webp': (b) => b.slice(0, 4).toString() === 'RIFF' };
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const uploadMenuImage = async (req, res) => {
  try {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body.image || ''));
    if (!m) return res.status(400).json({ success: false, message: 'Only JPG, PNG or WEBP images are allowed' });
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 2_000_000) return res.status(400).json({ success: false, message: 'Image must be smaller than 2 MB' });
    if (!MAGIC[m[1]](buf)) return res.status(400).json({ success: false, message: 'File content does not match the image type' });
    fs.mkdirSync(MENU_DIR, { recursive: true });
    const name = `${crypto.randomBytes(12).toString('hex')}.${EXT[m[1]]}`;
    fs.writeFileSync(path.join(MENU_DIR, name), buf);
    return res.status(201).json({ success: true, url: `/uploads/menu/${name}` });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
