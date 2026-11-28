import mongoose from 'mongoose';

const variantSchema = new mongoose.Schema({
  name: { type: String, required: true },
  price: { type: Number, required: true }
});

const modifierSchema = new mongoose.Schema({
  name: { type: String, required: true },
  price: { type: Number, default: 0 }
});

const menuItemSchema = new mongoose.Schema({
  name: { type: String, required: true },
  categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
  description: { type: String },
  image: { type: String },
  basePrice: { type: Number, required: true },
  variants: [variantSchema],
  modifiers: [modifierSchema],
  isAvailable: { type: Boolean, default: true },
  isFeatured: { type: Boolean, default: false },
  isArchived: { type: Boolean, default: false },
  taxClass: { type: String, default: 'standard' },
  allergenInfo: [{ type: String }],
  isVegetarian: { type: Boolean, default: false },
  spiceLevel: { type: Number, min: 0, max: 3, default: 0 },
  calories: { type: Number },
  prepTimeMinutes: { type: Number, default: 15 },
  recipeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Recipe' }
}, { timestamps: true });

export const MenuItem = mongoose.model('MenuItem', menuItemSchema);
