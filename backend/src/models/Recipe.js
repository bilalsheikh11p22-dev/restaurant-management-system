import mongoose from 'mongoose';

const recipeItemSchema = new mongoose.Schema({
  ingredientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ingredient', required: true },
  quantity: { type: Number, required: true },
  unit: { type: String, required: true }
});

const recipeSchema = new mongoose.Schema({
  menuItemId: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem', required: true, unique: true },
  name: { type: String },
  ingredients: [recipeItemSchema],
  version: { type: Number, default: 1 }
}, { timestamps: true });

export const Recipe = mongoose.model('Recipe', recipeSchema);
