import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema({
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
  orderNumber: String,
  type: { type: String, enum: ['payment', 'refund'], default: 'payment' },
  method: { type: String, enum: ['cash', 'card', 'digital', 'cod'], required: true },
  amount: { type: Number, required: true, min: 0 },          // amount applied to the bill (net of change)
  tendered: { type: Number, default: 0 },                     // cash handed over by guest
  changeGiven: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ['completed', 'pending', 'pending_approval', 'rejected', 'failed'],
    default: 'completed'
  },
  receivedBy: String,
  receivedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  shiftId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shift' },
  transactionRef: String,
  reason: String,                 // refunds
  approvedBy: String,
  approvedAt: Date,
  meta: { type: mongoose.Schema.Types.Mixed }
}, { timestamps: true });

export const Payment = mongoose.model('Payment', paymentSchema);
