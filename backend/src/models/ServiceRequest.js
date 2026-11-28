import mongoose from 'mongoose';

const serviceRequestSchema = new mongoose.Schema({
  tableId: { type: mongoose.Schema.Types.ObjectId, ref: 'Table', required: true },
  tableSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'TableSession' },
  requestType: {
    type: String,
    enum: ['need_waiter', 'request_bill', 'need_water', 'need_cutlery', 'other'],
    required: true
  },
  note: { type: String },
  status: {
    type: String,
    enum: ['new', 'accepted', 'in_progress', 'completed', 'cancelled'],
    default: 'new'
  },
  assignedWaiterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  completedAt: { type: Date },
  cancelledReason: { type: String }
}, { timestamps: true });

export const ServiceRequest = mongoose.model('ServiceRequest', serviceRequestSchema);
