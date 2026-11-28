import mongoose from 'mongoose';

const expenseSchema = new mongoose.Schema({
  title: { type: String, required: true },
  category: {
    type: String,
    enum: ['Utilities', 'Supplies', 'Maintenance', 'Salaries', 'Marketing', 'Miscellaneous'],
    default: 'Miscellaneous'
  },
  amount: { type: Number, required: true },
  paymentMethod: { type: String, default: 'Cash' },
  date: { type: Date, default: Date.now },
  note: { type: String },
  createdBy: { type: String, default: 'Staff' }
}, { timestamps: true });

export const Expense = mongoose.model('Expense', expenseSchema);
