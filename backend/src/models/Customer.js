import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const customerSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, lowercase: true, trim: true, unique: true, sparse: true },
  phone: { type: String, trim: true, unique: true, sparse: true },
  password: { type: String, required: true },
  address: { type: String, default: '' },
  area: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
  failedLoginCount: { type: Number, default: 0 },
  lockUntil: { type: Date },
  lastLoginAt: { type: Date }
}, { timestamps: true });

customerSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, await bcrypt.genSalt(10));
  next();
});
customerSchema.methods.comparePassword = function (pw) { return bcrypt.compare(pw, this.password); };

export const Customer = mongoose.model('Customer', customerSchema);
