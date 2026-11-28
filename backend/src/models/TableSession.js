import mongoose from 'mongoose';

const tableSessionSchema = new mongoose.Schema({
  tableId: { type: mongoose.Schema.Types.ObjectId, ref: 'Table', required: true },
  sessionToken: { type: String, required: true, unique: true },
  status: {
    type: String,
    enum: ['active', 'bill_requested', 'settled', 'closed', 'expired'],
    default: 'active'
  },
  guestCount: { type: Number, default: 2 },
  openedAt: { type: Date, default: Date.now },
  closedAt: { type: Date },
  closeReason: { type: String },
  // Dine-in QR payment choice made by the guest
  paymentRequest: {
    method: { type: String, enum: ['cash', 'online', 'card'] },
    status: { type: String, enum: ['awaiting_cash', 'paid'] },
    amount: { type: Number },
    requestedAt: { type: Date },
    paidAt: { type: Date },
    collectedBy: { type: String },
    transactionRef: { type: String }
  },
  createdBy: { type: String, default: 'QR_GUEST' }
}, { timestamps: true });

export const TableSession = mongoose.model('TableSession', tableSessionSchema);
