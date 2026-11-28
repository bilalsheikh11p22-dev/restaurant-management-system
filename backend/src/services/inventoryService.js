import { Recipe } from '../models/Recipe.js';
import { Ingredient } from '../models/Ingredient.js';
import { StockLedger } from '../models/StockLedger.js';
import { Order } from '../models/Order.js';
import { RestaurantSettings } from '../models/RestaurantSettings.js';
import { emitEvent } from './socketService.js';

/**
 * Stock policy
 *  - Stock is deducted ONCE when an order is created (flag claimed atomically => no duplicate deduction).
 *  - Cancelling restores it ONCE (flag released atomically => no duplicate reversal).
 *  - Quantities are never silently clamped to zero. If stock is short:
 *      * settings.blockOrdersOnStockShortage = true  -> order is rejected and everything rolled back
 *      * otherwise stock goes negative, the shortage is stored on the order + ledger and managers are alerted.
 */

const alertLowStock = (ingredient) => {
  const payload = {
    ingredientId: ingredient._id,
    name: ingredient.name,
    currentQty: ingredient.currentQty,
    unit: ingredient.unit,
    reorderLevel: ingredient.reorderLevel
  };
  emitEvent('role:owner', 'inventory:low-stock', payload);
  emitEvent('role:manager', 'inventory:low-stock', payload);
};

const buildConsumption = async (order) => {
  const needs = new Map(); // ingredientId -> qty
  for (const item of order.items) {
    const recipe = await Recipe.findOne({ menuItemId: item.menuItemId });
    if (!recipe?.ingredients?.length) continue;
    for (const ing of recipe.ingredients) {
      const key = String(ing.ingredientId);
      needs.set(key, (needs.get(key) || 0) + Number(ing.quantity) * Number(item.qty));
    }
  }
  return needs;
};

export const deductRecipeStock = async (order) => {
  // Atomically claim the deduction so concurrent calls can never deduct twice.
  const claimed = await Order.findOneAndUpdate(
    { _id: order._id, stockDeducted: { $ne: true } },
    { $set: { stockDeducted: true } },
    { new: true }
  );
  if (!claimed) return { skipped: true };

  const settings = (await RestaurantSettings.findOne()) || {};
  const needs = await buildConsumption(order);
  const done = [];
  const shortages = [];

  try {
    for (const [ingredientId, qty] of needs) {
      const ingredient = await Ingredient.findById(ingredientId);
      if (!ingredient) continue;

      if (settings.blockOrdersOnStockShortage) {
        // conditional atomic decrement - fails if there is not enough stock
        const res = await Ingredient.findOneAndUpdate(
          { _id: ingredientId, currentQty: { $gte: qty } },
          { $inc: { currentQty: -qty } },
          { new: true }
        );
        if (!res) throw new Error(`Insufficient stock for "${ingredient.name}" (need ${qty}${ingredient.unit}, have ${ingredient.currentQty}${ingredient.unit})`);
        done.push({ ingredientId, qty });
        if (res.currentQty <= res.reorderLevel) alertLowStock(res);
      } else {
        const res = await Ingredient.findOneAndUpdate({ _id: ingredientId }, { $inc: { currentQty: -qty } }, { new: true });
        done.push({ ingredientId, qty });
        if (res.currentQty < 0) {
          shortages.push({ ingredient: res.name, short: Math.abs(res.currentQty) });
          emitEvent('role:manager', 'inventory:shortage', { name: res.name, currentQty: res.currentQty, unit: res.unit, orderNumber: order.orderNumber });
        }
        if (res.currentQty <= res.reorderLevel) alertLowStock(res);
      }

      await StockLedger.create({
        ingredientId,
        movementType: 'sale_consumption',
        quantityDelta: -qty,
        unitCost: ingredient.unitCost,
        referenceType: 'order',
        referenceId: order.orderNumber,
        reason: `Deducted for order ${order.orderNumber}`,
        createdBy: order.createdBy || 'SYSTEM'
      });
    }
    if (shortages.length) await Order.updateOne({ _id: order._id }, { $set: { stockShortage: shortages } });
    return { skipped: false, shortages };
  } catch (err) {
    // roll back everything deducted so far, release the claim, re-throw
    for (const d of done) {
      await Ingredient.updateOne({ _id: d.ingredientId }, { $inc: { currentQty: d.qty } });
      await StockLedger.deleteOne({ ingredientId: d.ingredientId, referenceId: order.orderNumber, movementType: 'sale_consumption' });
    }
    await Order.updateOne({ _id: order._id }, { $set: { stockDeducted: false } });
    throw err;
  }
};

export const reverseRecipeStock = async (order, reason = 'Order Cancelled') => {
  // Atomically release the flag - only one caller can win => no double reversal
  const claimed = await Order.findOneAndUpdate(
    { _id: order._id, stockDeducted: true },
    { $set: { stockDeducted: false } },
    { new: true }
  );
  if (!claimed) return { skipped: true };

  const needs = await buildConsumption(order);
  for (const [ingredientId, qty] of needs) {
    const ingredient = await Ingredient.findOneAndUpdate({ _id: ingredientId }, { $inc: { currentQty: qty } }, { new: true });
    if (!ingredient) continue;
    await StockLedger.create({
      ingredientId,
      movementType: 'reversal',
      quantityDelta: qty,
      unitCost: ingredient.unitCost,
      referenceType: 'cancellation_reversal',
      referenceId: order.orderNumber,
      reason: `Reversal for ${order.orderNumber}: ${reason}`,
      createdBy: 'SYSTEM'
    });
  }
  return { skipped: false };
};

export const recordWastage = async ({ ingredientId, quantity, reason, createdBy }) => {
  const qty = Number(quantity);
  if (!(qty > 0)) throw new Error('Wastage quantity must be greater than zero');
  const ingredient = await Ingredient.findOneAndUpdate(
    { _id: ingredientId, currentQty: { $gte: qty } },
    { $inc: { currentQty: -qty } },
    { new: true }
  );
  if (!ingredient) {
    const exists = await Ingredient.findById(ingredientId);
    if (!exists) throw new Error('Ingredient not found');
    throw new Error(`Wastage (${qty}) is more than available stock (${exists.currentQty}). Use a stock adjustment to correct the count first.`);
  }
  const entry = await StockLedger.create({
    ingredientId,
    movementType: 'wastage',
    quantityDelta: -qty,
    unitCost: ingredient.unitCost,
    referenceType: 'wastage_entry',
    reason: reason || 'Spoilage/Waste',
    createdBy: createdBy || 'Manager'
  });
  if (ingredient.currentQty <= ingredient.reorderLevel) alertLowStock(ingredient);
  return { ingredient, entry };
};

export const recordStockAdjustment = async ({ ingredientId, quantityDelta, reason, createdBy }) => {
  const delta = Number(quantityDelta);
  if (!delta || Number.isNaN(delta)) throw new Error('Adjustment quantity must be a non-zero number');
  const ingredient = await Ingredient.findOneAndUpdate({ _id: ingredientId }, { $inc: { currentQty: delta } }, { new: true });
  if (!ingredient) throw new Error('Ingredient not found');
  if (ingredient.currentQty < 0) {
    // do not allow a manual count correction to leave negative stock
    await Ingredient.updateOne({ _id: ingredientId }, { $inc: { currentQty: -delta } });
    throw new Error('Adjustment would make stock negative');
  }
  const entry = await StockLedger.create({
    ingredientId,
    movementType: 'adjustment',
    quantityDelta: delta,
    unitCost: ingredient.unitCost,
    referenceType: 'manual_adjustment',
    reason: reason || 'Inventory count reconciliation',
    createdBy: createdBy || 'Manager'
  });
  if (ingredient.currentQty <= ingredient.reorderLevel) alertLowStock(ingredient);
  return { ingredient, entry };
};

/** Weighted-average costing used for stock valuation. */
export const applyPurchaseReceipt = async ({ ingredientId, qty, unitCost, poNumber, createdBy }) => {
  const ing = await Ingredient.findById(ingredientId);
  if (!ing) throw new Error('Ingredient not found');
  const onHand = Math.max(0, ing.currentQty);
  const newQty = ing.currentQty + qty;
  const avg = onHand + qty > 0 ? ((onHand * ing.unitCost) + (qty * unitCost)) / (onHand + qty) : unitCost;
  const updated = await Ingredient.findOneAndUpdate(
    { _id: ingredientId },
    { $inc: { currentQty: qty }, $set: { unitCost: Number(avg.toFixed(4)) } },
    { new: true }
  );
  await StockLedger.create({
    ingredientId,
    movementType: 'purchase_receive',
    quantityDelta: qty,
    unitCost,
    referenceType: 'purchase_order',
    referenceId: poNumber,
    reason: `Goods received against ${poNumber}`,
    createdBy: createdBy || 'Manager'
  });
  return { ingredient: updated, newQty };
};

export const applyPurchaseReturn = async ({ ingredientId, qty, unitCost, poNumber, reason, createdBy }) => {
  const updated = await Ingredient.findOneAndUpdate(
    { _id: ingredientId, currentQty: { $gte: qty } },
    { $inc: { currentQty: -qty } },
    { new: true }
  );
  if (!updated) throw new Error('Not enough stock on hand to return this quantity to the supplier');
  await StockLedger.create({
    ingredientId,
    movementType: 'purchase_return',
    quantityDelta: -qty,
    unitCost,
    referenceType: 'purchase_return',
    referenceId: poNumber,
    reason: `Returned to supplier (${poNumber}): ${reason || 'n/a'}`,
    createdBy: createdBy || 'Manager'
  });
  return updated;
};
