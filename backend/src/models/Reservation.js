import mongoose from 'mongoose';

const reservationSchema = new mongoose.Schema({
  guestName: { type: String, required: true },
  phone: { type: String, required: true },
  dateTime: { type: Date, required: true },
  partySize: { type: Number, required: true, min: 1 },
  tableId: { type: mongoose.Schema.Types.ObjectId, ref: 'Table' },
  tableName: { type: String },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'seated', 'completed', 'cancelled', 'no_show'],
    default: 'pending'
  },
  notes: { type: String },
  specialRequests: { type: String }
}, { timestamps: true });

export const Reservation = mongoose.model('Reservation', reservationSchema);
