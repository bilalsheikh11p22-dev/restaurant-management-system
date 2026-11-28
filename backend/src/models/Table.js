import mongoose from 'mongoose';

const tableSchema = new mongoose.Schema({
  tableName: { type: String, required: true, unique: true }, // e.g. T-01, VIP-1
  area: { type: String, default: 'Main Dining' }, // Indoor, Terrace, VIP, Rooftop
  capacity: { type: Number, default: 4 },
  status: {
    type: String,
    enum: ['available', 'occupied', 'reserved', 'needs_cleaning'],
    default: 'available'
  },
  activeQrToken: { type: String, unique: true, sparse: true },
  isActive: { type: Boolean, default: true },
  revokedQrTokens: [{ type: String }],
  qrTokenIssuedAt: { type: Date, default: Date.now },
  currentSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'TableSession' },
  assignedWaiterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  branchId: { type: String, default: 'MAIN_BRANCH' }
}, { timestamps: true });

export const Table = mongoose.model('Table', tableSchema);
