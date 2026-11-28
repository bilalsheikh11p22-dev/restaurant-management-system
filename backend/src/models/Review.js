import mongoose from 'mongoose';

const historySchema = new mongoose.Schema({
  action: String, // PUBLISHED | HIDDEN | FLAGGED | REPLIED | EDITED | DELETED
  by: String,
  note: String,
  at: { type: Date, default: Date.now }
}, { _id: false });

const reviewSchema = new mongoose.Schema({
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
  orderNumber: { type: String },
  orderItemId: { type: mongoose.Schema.Types.ObjectId, required: true },
  menuItemId: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem', required: true },
  itemName: { type: String },
  reviewerName: { type: String, default: 'Guest' },
  reviewerId: { type: String },            // hash of the order tracking / table-session token
  editTokenHash: { type: String },         // lets the author edit/delete from the same browser
  orderSource: { type: String, enum: ['POS', 'QR', 'WEBSITE'], required: true },
  orderType: { type: String, enum: ['dine_in', 'takeaway', 'delivery'] },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, maxlength: 1000 },
  images: [{ type: String }],
  isVerifiedPurchase: { type: Boolean, default: true },
  status: { type: String, enum: ['published', 'hidden', 'flagged', 'deleted'], default: 'published', index: true },
  helpfulCount: { type: Number, default: 0 },
  notHelpfulCount: { type: Number, default: 0 },
  voters: [{ type: String }],
  managerReply: {
    text: String,
    repliedBy: String,
    repliedAt: Date
  },
  history: [historySchema]
}, { timestamps: true });

// One review per eligible order item (editing updates the same document)
reviewSchema.index({ orderId: 1, orderItemId: 1 }, { unique: true });
reviewSchema.index({ menuItemId: 1, status: 1, createdAt: -1 });

export const Review = mongoose.model('Review', reviewSchema);
