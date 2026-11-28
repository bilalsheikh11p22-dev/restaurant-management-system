import mongoose from 'mongoose';

const ingredientSchema = new mongoose.Schema({
  name: { type: String, required: true },
  unit: {
    type: String,
    enum: ['kg', 'g', 'liter', 'ml', 'pcs', 'slice'],
    default: 'g'
  },
  currentQty: { type: Number, required: true, default: 0 },
  reorderLevel: { type: Number, required: true, default: 500 },
  unitCost: { type: Number, required: true, default: 0 }, // PKR per unit
  supplierName: { type: String, default: 'Fresh Farms Ltd' },
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier' },
  isActive: { type: Boolean, default: true },
  branchId: { type: String, default: 'MAIN_BRANCH' }
}, { timestamps: true });

export const Ingredient = mongoose.model('Ingredient', ingredientSchema);
