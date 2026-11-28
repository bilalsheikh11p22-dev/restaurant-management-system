import mongoose from 'mongoose';

const deliveryAssignmentSchema = new mongoose.Schema({
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
  riderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  assignmentMethod: {
    type: String,
    enum: ['AUTO', 'MANUAL'],
    default: 'AUTO'
  },
  status: {
    type: String,
    enum: ['offered', 'assigned', 'accepted', 'rejected', 'timed_out', 'picked_up', 'out_for_delivery', 'delivered', 'failed', 'cancelled', 'reassigned'],
    default: 'offered'
  },
  offeredAt: { type: Date, default: Date.now },
  acceptedAt: { type: Date },
  rejectedAt: { type: Date },
  timeoutAt: { type: Date },
  pickedUpAt: { type: Date },
  deliveredAt: { type: Date },
  assignedBy: { type: String, default: 'SYSTEM_AUTO' },
  rejectionReason: { type: String },
  reassignmentReason: { type: String },
  attemptNumber: { type: Number, default: 1 },
  respondedAt: { type: Date },
  responseSeconds: { type: Number },
  failureReason: { type: String },
  proofOfDelivery: {
    recipientName: { type: String },
    otp: { type: String },
    note: { type: String }
  }
}, { timestamps: true });

export const DeliveryAssignment = mongoose.model('DeliveryAssignment', deliveryAssignmentSchema);
