import mongoose from 'mongoose';

const score = { type: Number, min: 1, max: 5 };

const orderFeedbackSchema = new mongoose.Schema({
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
  orderNumber: String,
  orderSource: { type: String, enum: ['POS', 'QR', 'WEBSITE'], required: true },
  orderType: { type: String, enum: ['dine_in', 'takeaway', 'delivery'] },
  reviewerName: { type: String, default: 'Guest' },
  ratings: {
    overall: { ...score, required: true },
    food: score,
    taste: score,
    packaging: score,   // website / delivery orders
    delivery: score,    // website / delivery orders
    service: score,     // dine-in QR orders
    ambience: score     // dine-in QR orders
  },
  comment: { type: String, maxlength: 1000 },
  status: { type: String, enum: ['published', 'hidden', 'flagged'], default: 'published' }
}, { timestamps: true });

export const OrderFeedback = mongoose.model('OrderFeedback', orderFeedbackSchema);
