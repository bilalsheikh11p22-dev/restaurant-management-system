import mongoose from 'mongoose';

const shiftSchema = new mongoose.Schema({
  cashierId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  cashierName: { type: String },
  openedAt: { type: Date, default: Date.now },
  closedAt: { type: Date },
  openingCash: { type: Number, required: true, default: 0 },
  cashSales: { type: Number, default: 0 },
  cashRefunds: { type: Number, default: 0 },
  cardSales: { type: Number, default: 0 },
  digitalSales: { type: Number, default: 0 },
  orderCount: { type: Number, default: 0 },
  expectedCash: { type: Number, default: 0 },
  countedCash: { type: Number, default: 0 },
  variance: { type: Number, default: 0 },
  closingReason: { type: String },
  status: {
    type: String,
    enum: ['open', 'closed'],
    default: 'open'
  }
}, { timestamps: true });

export const Shift = mongoose.model('Shift', shiftSchema);
