import mongoose from 'mongoose';

const stockLedgerSchema = new mongoose.Schema({
  ingredientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ingredient', required: true },
  movementType: {
    type: String,
    enum: ['purchase_receive', 'purchase_return', 'sale_consumption', 'wastage', 'adjustment', 'reversal'],
    required: true
  },
  quantityDelta: { type: Number, required: true }, // positive or negative
  unitCost: { type: Number, default: 0 },
  referenceType: {
    type: String,
    enum: ['order', 'purchase_order', 'purchase_return', 'manual_adjustment', 'wastage_entry', 'cancellation_reversal'],
    default: 'manual_adjustment'
  },
  referenceId: { type: String },
  reason: { type: String },
  createdBy: { type: String, default: 'SYSTEM' }
}, { timestamps: true });

export const StockLedger = mongoose.model('StockLedger', stockLedgerSchema);
