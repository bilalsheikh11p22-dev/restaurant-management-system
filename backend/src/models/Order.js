import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema({
  menuItemId: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem' },
  name: { type: String, required: true },
  price: { type: Number, required: true },
  qty: { type: Number, required: true, min: 1 },
  variantName: { type: String },
  variantPrice: { type: Number, default: 0 },
  selectedModifiers: [{
    name: { type: String },
    price: { type: Number, default: 0 }
  }],
  notes: { type: String },
  itemTotal: { type: Number, required: true },
  kitchenStatus: {
    type: String,
    enum: ['queued', 'accepted', 'preparing', 'ready', 'served', 'unavailable'],
    default: 'queued'
  }
});

const orderSchema = new mongoose.Schema({
  orderNumber: { type: String, required: true, unique: true },
  orderSource: {
    type: String,
    enum: ['POS', 'QR', 'WEBSITE'],
    required: true
  },
  orderType: {
    type: String,
    enum: ['dine_in', 'takeaway', 'delivery'],
    required: true
  },
  branchId: { type: String, default: 'MAIN_BRANCH' },

  // Dine-in / Table fields
  tableId: { type: mongoose.Schema.Types.ObjectId, ref: 'Table' },
  tableName: { type: String },
  tableSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'TableSession' },

  // Delivery / Website fields
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', index: true }, // website account (optional)
  customerName: { type: String },
  customerPhone: { type: String },
  deliveryAddress: { type: String },
  deliveryArea: { type: String },
  deliveryInstructions: { type: String },
  secureTrackingToken: { type: String, sparse: true, index: true }, // SHA-256 hash of the public tracking token
  deliveryOtp: { type: String },

  // Order Items
  items: [orderItemSchema],

  // Financial Breakdown
  subtotal: { type: Number, required: true, default: 0 },
  discount: { type: Number, default: 0 },
  tax: { type: Number, default: 0 },
  serviceCharge: { type: Number, default: 0 },
  deliveryFee: { type: Number, default: 0 },
  total: { type: Number, required: true, default: 0 },

  // Payment
  paymentMethod: {
    type: String,
    enum: ['cash', 'card', 'cod', 'digital'],
    default: 'cash'
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'paid', 'partially_paid', 'cod_collected', 'partially_refunded', 'refunded'],
    default: 'pending'
  },
  paidAmount: { type: Number, default: 0 },   // net of refunds
  refundedAmount: { type: Number, default: 0 },
  changeDue: { type: Number, default: 0 },

  // Delivery Assignment Tracking
  assignedRiderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  deliveryAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'DeliveryAssignment' },
  deliveryStatus: {
    type: String,
    enum: ['unassigned', 'assigned', 'accepted', 'picked_up', 'out_for_delivery', 'delivered', 'failed', 'returned'],
    default: 'unassigned'
  },
  codReconciled: { type: Boolean, default: false },
  cod: {
    expectedAmount: { type: Number, default: 0 },
    collectedAmount: { type: Number },
    collectedAt: { type: Date },
    collectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    handedOverAmount: { type: Number },
    handedOverAt: { type: Date },
    receivedBy: { type: String },
    reconciledAt: { type: Date },
    reconciledBy: { type: String },
    discrepancy: { type: Number, default: 0 },
    discrepancyNote: { type: String },
    status: { type: String, enum: ['not_applicable', 'pending', 'collected', 'handed_over', 'reconciled', 'discrepancy'], default: 'not_applicable' }
  },

  // Overall Status
  orderStatus: {
    type: String,
    enum: ['submitted', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'delivered', 'served', 'completed', 'cancelled'],
    default: 'submitted'
  },
  stockDeducted: { type: Boolean, default: false },
  stockShortage: [{ ingredient: String, short: Number }],
  cancellationReason: { type: String },
  createdBy: { type: String, default: 'SYSTEM' }
}, { timestamps: true });

orderSchema.index({ createdAt: -1 });
orderSchema.index({ tableSessionId: 1 });
orderSchema.index({ assignedRiderId: 1, deliveryStatus: 1 });

export const Order = mongoose.model('Order', orderSchema);
