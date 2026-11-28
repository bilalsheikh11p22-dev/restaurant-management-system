import { Ingredient } from '../models/Ingredient.js';
import { Recipe } from '../models/Recipe.js';
import { StockLedger } from '../models/StockLedger.js';
import { recordWastage, recordStockAdjustment } from '../services/inventoryService.js';

export const getIngredients = async (req, res) => {
  try {
    const ingredients = await Ingredient.find().sort({ name: 1 });
    return res.json({ success: true, ingredients });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const createIngredient = async (req, res) => {
  try {
    const ingredient = await Ingredient.create(req.body);

    // Initial stock ledger entry
    if (ingredient.currentQty > 0) {
      await StockLedger.create({
        ingredientId: ingredient._id,
        movementType: 'purchase_receive',
        quantityDelta: ingredient.currentQty,
        unitCost: ingredient.unitCost,
        referenceType: 'manual_adjustment',
        reason: 'Initial opening stock',
        createdBy: req.user?.name || 'Manager'
      });
    }

    return res.status(201).json({ success: true, ingredient });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getInventoryLedger = async (req, res) => {
  try {
    const { ingredientId } = req.query;
    const filter = {};
    if (ingredientId) filter.ingredientId = ingredientId;

    const ledger = await StockLedger.find(filter)
      .populate('ingredientId', 'name unit')
      .sort({ createdAt: -1 })
      .limit(100);

    return res.json({ success: true, ledger });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const postStockAdjustment = async (req, res) => {
  try {
    const { ingredientId, quantityDelta, reason } = req.body;
    const result = await recordStockAdjustment({
      ingredientId,
      quantityDelta,
      reason,
      createdBy: req.user?.name
    });
    return res.json({ success: true, result });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const postWastage = async (req, res) => {
  try {
    const { ingredientId, quantity, reason } = req.body;
    const result = await recordWastage({
      ingredientId,
      quantity,
      reason,
      createdBy: req.user?.name
    });
    return res.json({ success: true, result });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const getLowStockAlerts = async (req, res) => {
  try {
    const alerts = await Ingredient.find({
      $expr: { $lte: ['$currentQty', '$reorderLevel'] }
    });
    return res.json({ success: true, count: alerts.length, alerts });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getRecipes = async (req, res) => {
  try {
    const recipes = await Recipe.find()
      .populate('menuItemId', 'name basePrice')
      .populate('ingredients.ingredientId', 'name unit unitCost');
    return res.json({ success: true, recipes });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const saveRecipe = async (req, res) => {
  try {
    const { menuItemId, ingredients } = req.body;
    let recipe = await Recipe.findOne({ menuItemId });

    if (recipe) {
      recipe.ingredients = ingredients;
      recipe.version += 1;
      await recipe.save();
    } else {
      recipe = await Recipe.create({
        menuItemId,
        ingredients
      });
    }

    return res.json({ success: true, recipe });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const updateIngredient = async (req, res) => {
  try {
    const allowed = ['name', 'unit', 'reorderLevel', 'supplierName', 'supplierId', 'isActive'];
    const update = {};
    for (const k of allowed) if (req.body[k] !== undefined) update[k] = req.body[k];
    const ingredient = await Ingredient.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!ingredient) return res.status(404).json({ success: false, message: 'Ingredient not found' });
    return res.json({ success: true, ingredient });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const getInventoryReport = async (req, res) => {
  try {
    const days = Math.min(Number(req.query.days) || 30, 365);
    const since = new Date(Date.now() - days * 86400000);
    const rows = await StockLedger.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: { ingredientId: '$ingredientId', type: '$movementType' }, qty: { $sum: '$quantityDelta' }, value: { $sum: { $multiply: ['$quantityDelta', '$unitCost'] } } } }
    ]);
    const ingredients = await Ingredient.find();
    const byId = Object.fromEntries(ingredients.map((i) => [String(i._id), i]));
    const report = {};
    for (const r of rows) {
      const id = String(r._id.ingredientId);
      const ing = byId[id];
      if (!ing) continue;
      report[id] = report[id] || { name: ing.name, unit: ing.unit, onHand: ing.currentQty, purchased: 0, consumed: 0, wasted: 0, adjusted: 0, wastageValue: 0 };
      if (r._id.type === 'purchase_receive') report[id].purchased += r.qty;
      if (r._id.type === 'purchase_return') report[id].purchased += r.qty;
      if (r._id.type === 'sale_consumption') report[id].consumed += Math.abs(r.qty);
      if (r._id.type === 'reversal') report[id].consumed -= Math.abs(r.qty);
      if (r._id.type === 'wastage') { report[id].wasted += Math.abs(r.qty); report[id].wastageValue += Math.abs(r.value); }
      if (r._id.type === 'adjustment') report[id].adjusted += r.qty;
    }
    const low = ingredients.filter((i) => i.currentQty <= i.reorderLevel).length;
    return res.json({ success: true, periodDays: days, lowStockCount: low, rows: Object.values(report) });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
