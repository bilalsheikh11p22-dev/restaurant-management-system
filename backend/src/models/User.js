import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  role: {
    type: String,
    enum: ['owner', 'manager', 'cashier', 'kitchen', 'waiter', 'rider'],
    default: 'waiter'
  },
  phone: { type: String },
  branchId: { type: String, default: 'MAIN_BRANCH' },
  permissions: [{ type: String }],
  isActive: { type: Boolean, default: true },
  onShift: { type: Boolean, default: true },
  currentWorkload: { type: Number, default: 0 }, // For riders
  serviceZones: [{ type: String }],      // riders: delivery zones they can serve (empty = all)
  lastLoginAt: { type: Date },
  failedLoginCount: { type: Number, default: 0 },
  lockUntil: { type: Date },
  resetTokenHash: { type: String },
  resetTokenExpires: { type: Date }
}, { timestamps: true });

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.comparePassword = async function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

export const User = mongoose.model('User', userSchema);
