import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { Review } from '../models/Review.js';
import { OrderFeedback } from '../models/OrderFeedback.js';
import { Order } from '../models/Order.js';
import { Table } from '../models/Table.js';
import { TableSession } from '../models/TableSession.js';
import { sha256 } from '../utils/security.js';
import { getSettingsOrDefault } from '../services/pricingService.js';
import { emitEvent } from '../services/socketService.js';
import { logAudit } from '../utils/audit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOAD_DIR = process.env.UPLOAD_DIR || (process.env.VERCEL ? '/tmp/uploads' : path.join(__dirname, '..', '..', 'uploads'));
const REVIEW_DIR = path.join(UPLOAD_DIR, 'reviews');
fs.mkdirSync(REVIEW_DIR, { recursive: true });

const ELIGIBLE_STATUSES = ['served', 'delivered', 'completed'];
const MAX_IMAGES = 3;
const MAX_IMAGE_BYTES = 1_500_000;
const MAGIC = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8,
  'image/png': (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  'image/webp': (b) => b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP'
};
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Validates data-URL images (type, size AND magic bytes) and stores them on disk. */
const saveImages = (images = []) => {
  if (!Array.isArray(images)) return [];
  if (images.length > MAX_IMAGES) throw new Error(`You can upload up to ${MAX_IMAGES} photos`);
  const urls = [];
  for (const dataUrl of images) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl));
    if (!m) throw new Error('Only JPG, PNG or WEBP photos are allowed');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > MAX_IMAGE_BYTES) throw new Error('Each photo must be smaller than 1.5 MB');
    if (!MAGIC[m[1]](buf)) throw new Error('File content does not match its image type');
    const name = `${crypto.randomBytes(12).toString('hex')}.${EXT[m[1]]}`;
    fs.writeFileSync(path.join(REVIEW_DIR, name), buf);
    urls.push(`/uploads/reviews/${name}`);
  }
  return urls;
};
const deleteImages = (urls = []) => {
  for (const u of urls) {
    const f = path.join(REVIEW_DIR, path.basename(u));
    if (f.startsWith(REVIEW_DIR)) fs.promises.unlink(f).catch(() => {});
  }
};

/** Hide personal information in public displays: "Ayesha Khan" -> "Ayesha K." */
const publicName = (name = 'Guest') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Guest';
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0]}.`;
};
const publicReview = (r) => ({
  id: r._id,
  itemName: r.itemName,
  menuItemId: r.menuItemId,
  reviewerName: publicName(r.reviewerName),
  rating: r.rating,
  comment: r.comment,
  images: r.images,
  isVerifiedPurchase: r.isVerifiedPurchase,
  orderSource: r.orderSource,
  helpfulCount: r.helpfulCount,
  notHelpfulCount: r.notHelpfulCount,
  managerReply: r.managerReply?.text ? { text: r.managerReply.text, at: r.managerReply.repliedAt } : undefined,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt
});

/** Resolve an order for a customer holding EITHER a website tracking token OR a QR table-session token. */
const resolveCustomerOrder = async ({ trackingToken, qrToken, sessionToken, orderNumber }) => {
  if (trackingToken) {
    const order = await Order.findOne({ secureTrackingToken: sha256(trackingToken) });
    return order ? { order, reviewerKey: sha256(`track:${trackingToken}`) } : null;
  }
  if (qrToken && sessionToken && orderNumber) {
    const table = await Table.findOne({ $or: [{ activeQrToken: qrToken }, { revokedQrTokens: qrToken }] });
    if (!table) return null;
    const session = await TableSession.findOne({ sessionToken, tableId: table._id });
    if (!session) return null;
    const order = await Order.findOne({ orderNumber, tableSessionId: session._id });
    return order ? { order, reviewerKey: sha256(`session:${sessionToken}`) } : null;
  }
  return null;
};

const customerParams = (req) => ({
  trackingToken: req.body?.trackingToken || req.query.trackingToken,
  qrToken: req.body?.qrToken || req.query.qrToken,
  sessionToken: req.body?.sessionToken || req.query.sessionToken,
  orderNumber: req.body?.orderNumber || req.query.orderNumber
});

const summarize = async (match) => {
  const rows = await Review.aggregate([
    { $match: { status: 'published', ...match } },
    { $group: { _id: '$rating', n: { $sum: 1 } } }
  ]);
  const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let total = 0;
  let sum = 0;
  for (const r of rows) { breakdown[r._id] = r.n; total += r.n; sum += r._id * r.n; }
  return { average: total ? Math.round((sum / total) * 10) / 10 : 0, count: total, breakdown };
};

// ---------------- PUBLIC (customers) ----------------

/** Which items of this order can be reviewed, with any existing review. */
export const getEligibleItems = async (req, res) => {
  try {
    const found = await resolveCustomerOrder(customerParams(req));
    if (!found) return res.status(404).json({ success: false, message: 'Order not found' });
    const { order } = found;
    const eligible = ELIGIBLE_STATUSES.includes(order.orderStatus);
    const existing = await Review.find({ orderId: order._id, status: { $ne: 'deleted' } });
    const feedback = await OrderFeedback.findOne({ orderId: order._id });
    return res.json({
      success: true,
      orderNumber: order.orderNumber,
      orderSource: order.orderSource,
      eligible,
      reason: eligible ? undefined : 'You can review items once your order has been served or delivered.',
      items: order.items.map((it) => {
        const rev = existing.find((r) => String(r.orderItemId) === String(it._id));
        return { orderItemId: it._id, menuItemId: it.menuItemId, name: it.name, review: rev ? { id: rev._id, rating: rev.rating, comment: rev.comment, images: rev.images, status: rev.status } : null };
      }),
      feedback: feedback ? { ratings: feedback.ratings, comment: feedback.comment } : null
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const createReview = async (req, res) => {
  try {
    const found = await resolveCustomerOrder(customerParams(req));
    if (!found) return res.status(404).json({ success: false, message: 'Order not found' });
    const { order, reviewerKey } = found;

    if (!ELIGIBLE_STATUSES.includes(order.orderStatus)) {
      return res.status(403).json({ success: false, message: 'You can review items once your order has been served or delivered.' });
    }
    const { orderItemId, rating, comment, reviewerName, images } = req.body;
    const item = order.items.id(orderItemId);
    if (!item) return res.status(400).json({ success: false, message: 'That item is not part of this order' });

    const stars = Number(rating);
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) return res.status(400).json({ success: false, message: 'Rating must be 1 to 5 stars' });

    const dup = await Review.findOne({ orderId: order._id, orderItemId: item._id });
    if (dup && dup.status !== 'deleted') {
      return res.status(409).json({ success: false, message: 'You have already reviewed this item. You can edit your review instead.' });
    }

    const text = String(comment || '').trim().slice(0, 1000);
    const links = (text.match(/https?:\/\/|www\./gi) || []).length;
    const saved = saveImages(images);
    const editToken = crypto.randomBytes(16).toString('hex');

    const doc = {
      orderId: order._id, orderNumber: order.orderNumber, orderItemId: item._id,
      menuItemId: item.menuItemId, itemName: item.name,
      reviewerName: String(reviewerName || order.customerName || 'Guest').slice(0, 60),
      reviewerId: reviewerKey, editTokenHash: sha256(editToken),
      orderSource: order.orderSource, orderType: order.orderType,
      rating: stars, comment: text, images: saved, isVerifiedPurchase: true,
      status: links > 1 ? 'flagged' : 'published', // spam guard: multiple links go to moderation
      history: [{ action: links > 1 ? 'FLAGGED' : 'PUBLISHED', by: 'SYSTEM', note: links > 1 ? 'Auto-flagged: contains links' : undefined }]
    };
    const review = dup
      ? await Review.findOneAndUpdate({ _id: dup._id }, { $set: { ...doc, helpfulCount: 0, notHelpfulCount: 0, voters: [] } }, { new: true })
      : await Review.create(doc);

    emitEvent('role:manager', 'review:new', { reviewId: review._id, itemName: review.itemName, rating: review.rating, status: review.status });
    return res.status(201).json({ success: true, review: publicReview(review), editToken, pendingModeration: review.status !== 'published' });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

const loadOwned = async (req) => {
  const review = await Review.findById(req.params.id);
  if (!review || review.status === 'deleted') return { error: [404, 'Review not found'] };
  const token = req.body?.editToken || req.query.editToken;
  if (!token || sha256(token) !== review.editTokenHash) return { error: [403, 'You can only change your own review'] };
  return { review };
};

export const updateReview = async (req, res) => {
  try {
    const settings = await getSettingsOrDefault();
    if (settings.allowReviewEdit === false) return res.status(403).json({ success: false, message: 'Editing reviews is disabled' });
    const { review, error } = await loadOwned(req);
    if (error) return res.status(error[0]).json({ success: false, message: error[1] });

    if (req.body.rating !== undefined) {
      const stars = Number(req.body.rating);
      if (!Number.isInteger(stars) || stars < 1 || stars > 5) return res.status(400).json({ success: false, message: 'Rating must be 1 to 5 stars' });
      review.rating = stars;
    }
    if (req.body.comment !== undefined) review.comment = String(req.body.comment).trim().slice(0, 1000);
    if (Array.isArray(req.body.images)) {
      const keep = req.body.images.filter((u) => review.images.includes(u));
      const fresh = req.body.images.filter((u) => String(u).startsWith('data:'));
      deleteImages(review.images.filter((u) => !keep.includes(u)));
      if (keep.length + fresh.length > MAX_IMAGES) throw new Error(`You can upload up to ${MAX_IMAGES} photos`);
      review.images = [...keep, ...saveImages(fresh)];
    }
    review.history.push({ action: 'EDITED', by: 'customer' });
    if (review.status === 'hidden') review.status = 'published';
    await review.save();
    return res.json({ success: true, review: publicReview(review) });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const deleteReviewPublic = async (req, res) => {
  try {
    const settings = await getSettingsOrDefault();
    if (settings.allowReviewDelete === false) return res.status(403).json({ success: false, message: 'Deleting reviews is disabled' });
    const { review, error } = await loadOwned(req);
    if (error) return res.status(error[0]).json({ success: false, message: error[1] });
    deleteImages(review.images);
    review.images = [];
    review.status = 'deleted';
    review.history.push({ action: 'DELETED', by: 'customer' });
    await review.save();
    return res.json({ success: true, message: 'Review deleted' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const voteHelpful = async (req, res) => {
  try {
    const settings = await getSettingsOrDefault();
    if (settings.helpfulVotesEnabled === false) return res.status(403).json({ success: false, message: 'Voting is disabled' });
    const voter = String(req.body.voterKey || '').slice(0, 64);
    if (voter.length < 8) return res.status(400).json({ success: false, message: 'Missing voter key' });
    const voterHash = sha256(voter);
    const review = await Review.findOne({ _id: req.params.id, status: 'published' });
    if (!review) return res.status(404).json({ success: false, message: 'Review not found' });
    if (review.voters.includes(voterHash)) return res.status(409).json({ success: false, message: 'You already voted on this review' });
    const field = req.body.helpful === false ? 'notHelpfulCount' : 'helpfulCount';
    review.voters.push(voterHash);
    review[field] += 1;
    await review.save();
    return res.json({ success: true, helpfulCount: review.helpfulCount, notHelpfulCount: review.notHelpfulCount });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const listPublicReviews = async (req, res) => {
  try {
    const { menuItemId, source, sort = 'recent' } = req.query;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(30, Number(req.query.limit) || 10);
    const filter = { status: 'published' };
    if (menuItemId) {
      if (!mongoose.isValidObjectId(menuItemId)) return res.status(400).json({ success: false, message: 'Invalid item' });
      filter.menuItemId = menuItemId;
    }
    if (source) filter.orderSource = String(source);
    const sorter = sort === 'helpful' ? { helpfulCount: -1, createdAt: -1 } : sort === 'top' ? { rating: -1, createdAt: -1 } : { createdAt: -1 };
    const [reviews, total, summary] = await Promise.all([
      Review.find(filter).sort(sorter).skip((page - 1) * limit).limit(limit),
      Review.countDocuments(filter),
      summarize(menuItemId ? { menuItemId: new mongoose.Types.ObjectId(menuItemId) } : {})
    ]);
    return res.json({ success: true, reviews: reviews.map(publicReview), total, page, pages: Math.ceil(total / limit), summary });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/** menuItemId -> { average, count } for menu cards, plus restaurant-wide rating. */
export const publicRatingsMap = async (req, res) => {
  try {
    const rows = await Review.aggregate([
      { $match: { status: 'published' } },
      { $group: { _id: '$menuItemId', avg: { $avg: '$rating' }, count: { $sum: 1 } } }
    ]);
    const items = {};
    for (const r of rows) items[r._id] = { average: Math.round(r.avg * 10) / 10, count: r.count };
    const fb = await OrderFeedback.aggregate([
      { $match: { status: 'published' } },
      { $group: { _id: null, avg: { $avg: '$ratings.overall' }, count: { $sum: 1 } } }
    ]);
    const overall = await summarize({});
    return res.json({
      success: true,
      items,
      restaurant: { average: fb[0] ? Math.round(fb[0].avg * 10) / 10 : overall.average, count: fb[0]?.count || overall.count, itemReviews: overall }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const submitOrderFeedback = async (req, res) => {
  try {
    const found = await resolveCustomerOrder(customerParams(req));
    if (!found) return res.status(404).json({ success: false, message: 'Order not found' });
    const { order } = found;
    if (!ELIGIBLE_STATUSES.includes(order.orderStatus)) return res.status(403).json({ success: false, message: 'You can leave feedback once your order is served or delivered.' });

    const r = req.body.ratings || {};
    const clean = {};
    const allowed = order.orderType === 'delivery'
      ? ['overall', 'food', 'taste', 'packaging', 'delivery']
      : ['overall', 'food', 'taste', 'service', 'ambience'];
    for (const k of allowed) {
      if (r[k] === undefined || r[k] === null || r[k] === '') continue;
      const n = Number(r[k]);
      if (!Number.isInteger(n) || n < 1 || n > 5) return res.status(400).json({ success: false, message: `Invalid rating for ${k}` });
      clean[k] = n;
    }
    if (!clean.overall) return res.status(400).json({ success: false, message: 'Please give an overall rating' });

    const fb = await OrderFeedback.findOneAndUpdate(
      { orderId: order._id },
      { $set: { orderNumber: order.orderNumber, orderSource: order.orderSource, orderType: order.orderType, reviewerName: String(req.body.reviewerName || order.customerName || 'Guest').slice(0, 60), ratings: clean, comment: String(req.body.comment || '').slice(0, 1000) } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return res.status(201).json({ success: true, feedback: { ratings: fb.ratings, comment: fb.comment } });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

// ---------------- STAFF (owner / manager) ----------------

export const listReviewsAdmin = async (req, res) => {
  try {
    const { rating, status, source, menuItemId, from, to, q } = req.query;
    const filter = { status: { $ne: 'deleted' } };
    if (rating) filter.rating = Number(rating);
    if (status) filter.status = String(status);
    if (source) filter.orderSource = String(source);
    if (menuItemId && mongoose.isValidObjectId(menuItemId)) filter.menuItemId = menuItemId;
    if (from || to) filter.createdAt = { ...(from && { $gte: new Date(from) }), ...(to && { $lte: new Date(`${to}T23:59:59.999Z`) }) };
    if (q) filter.$or = [{ comment: { $regex: String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 50), $options: 'i' } }, { itemName: { $regex: String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 50), $options: 'i' } }];
    const reviews = await Review.find(filter).select('-voters -editTokenHash -reviewerId').sort({ createdAt: -1 }).limit(300);
    return res.json({ success: true, reviews });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const moderateReview = async (req, res) => {
  try {
    const { status, note } = req.body;
    if (!['published', 'hidden', 'flagged'].includes(status)) return res.status(400).json({ success: false, message: 'Invalid status' });
    const review = await Review.findById(req.params.id);
    if (!review || review.status === 'deleted') return res.status(404).json({ success: false, message: 'Review not found' });
    review.status = status;
    review.history.push({ action: status.toUpperCase(), by: req.user.name, note });
    await review.save();
    await logAudit({ req, action: `REVIEW_${status.toUpperCase()}`, entityType: 'Review', entityId: review._id, details: { item: review.itemName, note } });
    return res.json({ success: true, review });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const replyToReview = async (req, res) => {
  try {
    const text = String(req.body.text || '').trim().slice(0, 600);
    if (!text) return res.status(400).json({ success: false, message: 'Reply cannot be empty' });
    const review = await Review.findById(req.params.id);
    if (!review || review.status === 'deleted') return res.status(404).json({ success: false, message: 'Review not found' });
    review.managerReply = { text, repliedBy: req.user.name, repliedAt: new Date() };
    review.history.push({ action: 'REPLIED', by: req.user.name, note: text.slice(0, 120) });
    await review.save();
    await logAudit({ req, action: 'REVIEW_REPLIED', entityType: 'Review', entityId: review._id });
    return res.json({ success: true, review });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const reviewStats = async (req, res) => {
  try {
    const days = Math.min(Number(req.query.days) || 30, 365);
    const since = new Date(Date.now() - days * 86400000);
    const base = { status: 'published', createdAt: { $gte: since } };

    const [overall, byItem, bySource, trend, pending, fbBySource] = await Promise.all([
      summarize({ createdAt: { $gte: since } }),
      Review.aggregate([
        { $match: base },
        { $group: { _id: '$menuItemId', name: { $first: '$itemName' }, avg: { $avg: '$rating' }, count: { $sum: 1 } } }
      ]),
      Review.aggregate([{ $match: base }, { $group: { _id: '$orderSource', avg: { $avg: '$rating' }, count: { $sum: 1 } } }]),
      Review.aggregate([
        { $match: base },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, avg: { $avg: '$rating' }, count: { $sum: 1 }, positive: { $sum: { $cond: [{ $gte: ['$rating', 4] }, 1, 0] } }, negative: { $sum: { $cond: [{ $lte: ['$rating', 2] }, 1, 0] } } } },
        { $sort: { _id: 1 } }
      ]),
      Review.countDocuments({ status: 'flagged' }),
      OrderFeedback.aggregate([
        { $match: { status: 'published', createdAt: { $gte: since } } },
        { $group: { _id: '$orderSource', overall: { $avg: '$ratings.overall' }, food: { $avg: '$ratings.food' }, taste: { $avg: '$ratings.taste' }, packaging: { $avg: '$ratings.packaging' }, delivery: { $avg: '$ratings.delivery' }, service: { $avg: '$ratings.service' }, ambience: { $avg: '$ratings.ambience' }, count: { $sum: 1 } } }
      ])
    ]);

    const r1 = (n) => (n == null ? null : Math.round(n * 10) / 10);
    const items = byItem.map((i) => ({ menuItemId: i._id, name: i.name, average: r1(i.avg), count: i.count }));
    const qualified = items.filter((i) => i.count >= 1);
    return res.json({
      success: true,
      stats: {
        periodDays: days,
        ...overall,
        pendingModeration: pending,
        topRated: [...qualified].sort((a, b) => b.average - a.average || b.count - a.count).slice(0, 5),
        lowestRated: [...qualified].sort((a, b) => a.average - b.average || b.count - a.count).slice(0, 5),
        bySource: bySource.map((s) => ({ source: s._id, average: r1(s.avg), count: s.count })),
        trend: trend.map((t) => ({ date: t._id, average: r1(t.avg), count: t.count, positive: t.positive, negative: t.negative })),
        orderFeedback: fbBySource.map((f) => ({ source: f._id, count: f.count, overall: r1(f.overall), food: r1(f.food), taste: r1(f.taste), packaging: r1(f.packaging), delivery: r1(f.delivery), service: r1(f.service), ambience: r1(f.ambience) }))
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const listOrderFeedback = async (req, res) => {
  try {
    const filter = {};
    if (req.query.source) filter.orderSource = String(req.query.source);
    const feedback = await OrderFeedback.find(filter).sort({ createdAt: -1 }).limit(200);
    return res.json({ success: true, feedback });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
