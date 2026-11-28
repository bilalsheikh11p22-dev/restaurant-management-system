import express from 'express';
import {
  getEligibleItems, createReview, updateReview, deleteReviewPublic, voteHelpful, listPublicReviews, publicRatingsMap,
  submitOrderFeedback, listReviewsAdmin, moderateReview, replyToReview, reviewStats, listOrderFeedback
} from '../controllers/reviewController.js';
import { protect, authorizeRoles } from '../middleware/auth.js';
import { rateLimit } from '../utils/security.js';

const router = express.Router();
const writeLimiter = rateLimit({ windowMs: 10 * 60_000, max: 20, keyPrefix: 'review', message: 'Too many review submissions. Please try again later.' });
const readLimiter = rateLimit({ windowMs: 60_000, max: 120, keyPrefix: 'review-read' });
const staff = [protect, authorizeRoles('owner', 'manager')];

// Public (customers)
router.get('/public/reviews', readLimiter, listPublicReviews);
router.get('/public/reviews/ratings', readLimiter, publicRatingsMap);
router.get('/public/reviews/eligible', readLimiter, getEligibleItems);
router.post('/public/reviews', writeLimiter, createReview);
router.put('/public/reviews/:id', writeLimiter, updateReview);
router.delete('/public/reviews/:id', writeLimiter, deleteReviewPublic);
router.post('/public/reviews/:id/vote', writeLimiter, voteHelpful);
router.post('/public/feedback', writeLimiter, submitOrderFeedback);

// Management
router.get('/reviews', ...staff, listReviewsAdmin);
router.get('/reviews/stats', ...staff, reviewStats);
router.get('/reviews/feedback', ...staff, listOrderFeedback);
router.patch('/reviews/:id/moderate', ...staff, moderateReview);
router.post('/reviews/:id/reply', ...staff, replyToReview);

export default router;
