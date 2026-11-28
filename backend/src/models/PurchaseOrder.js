import mongoose from 'mongoose';

const poItemSchema = new mongoose.Schema({
  ingredientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ingredient', required: true },
  name: String,
  unit: String,
  qty: { type: Number, required: true, min: 0.0001 },
  unitCost: { type: Number, required: true, min: 0 },
  receivedQty: { type: Number, default: 0 },
  returnedQty: { type: Number, default: 0 }
});

const purchaseOrderSchema = new mongoose.Schema({
  poNumber: { type: String, required: true, unique: true },
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
  supplierName: String,
  status: {
    type: String,
    enum: ['draft', 'pending_approval', 'approved', 'partially_received', 'received', 'cancelled'],
    default: 'draft'
  },
  items: [poItemSchema],
  expectedDate: Date,
  notes: String,
  orderedTotal: { type: Number, default: 0 },
  receivedValue: { type: Number, default: 0 },
  returnedValue: { type: Number, default: 0 },
  paidTotal: { type: Number, default: 0 },
  createdBy: String,
  approvedBy: String,
  approvedAt: Date,
  receipts: [{
    receivedAt: { type: Date, default: Date.now },
    receivedBy: String,
    note: String,
    lines: [{ ingredientId: mongoose.Schema.Types.ObjectId, name: String, qty: Number, unitCost: Number }]
  }],
  invoices: [{
    invoiceNumber: String,
    amount: Number,
    invoiceDate: { type: Date, default: Date.now },
    note: String
  }],
  payments: [{
    amount: Number,
    method: { type: String, default: 'cash' },
    paidAt: { type: Date, default: Date.now },
    paidBy: String,
    note: String
  }],
  returns: [{
    returnedAt: { type: Date, default: Date.now },
    returnedBy: String,
    reason: String,
    creditAmount: Number,
    lines: [{ ingredientId: mongoose.Schema.Types.ObjectId, name: String, qty: Number, unitCost: Number }]
  }]
}, { timestamps: true });

export const PurchaseOrder = mongoose.model('PurchaseOrder', purchaseOrderSchema);
