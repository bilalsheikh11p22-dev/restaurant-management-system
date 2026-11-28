import { MenuItem } from '../models/MenuItem.js';
import { RestaurantSettings } from '../models/RestaurantSettings.js';

const DEFAULTS = { taxPercent: 5, serviceChargePercent: 2, defaultDeliveryFee: 150, zones: [] };

export const getSettingsOrDefault = async () => (await RestaurantSettings.findOne()) || DEFAULTS;

export const findZone = (settings, deliveryArea) =>
  settings.zones?.find((z) => z.name?.toLowerCase() === String(deliveryArea || '').toLowerCase() && z.isActive !== false);

/**
 * Single source of truth for every price in the system.
 * Prices, availability, tax, service charge, delivery fee and totals are ALWAYS
 * recomputed here on the server - values sent by any frontend are ignored.
 */
export const calculateOrderTotals = async ({ items, orderType, deliveryArea, discountAmount = 0, enforceZone = false }) => {
  const settings = await getSettingsOrDefault();

  if (!Array.isArray(items) || !items.length) throw new Error('Order items cannot be empty');
  if (items.length > 60) throw new Error('Too many line items in one order');

  let subtotal = 0;
  const verifiedItems = [];

  for (const item of items) {
    const qty = Math.floor(Number(item.qty || 1));
    if (!(qty >= 1 && qty <= 50)) throw new Error('Item quantity must be between 1 and 50');

    const menuItem = await MenuItem.findById(item.menuItemId);
    if (!menuItem || !menuItem.isAvailable) {
      throw new Error(`Item "${item.name || 'Unknown'}" is not available`);
    }

    let unitPrice = menuItem.basePrice;
    let variantName = '';
    let variantPrice = 0;

    if (item.variantName) {
      const foundVariant = menuItem.variants?.find((v) => v.name === item.variantName);
      if (!foundVariant) throw new Error(`Size "${item.variantName}" is not available for ${menuItem.name}`);
      variantName = foundVariant.name;
      variantPrice = foundVariant.price;
      unitPrice = variantPrice;
    }

    const verifiedModifiers = [];
    let modifiersCost = 0;
    if (Array.isArray(item.selectedModifiers)) {
      for (const mod of item.selectedModifiers) {
        const foundMod = menuItem.modifiers?.find((m) => m.name === mod.name);
        if (foundMod) {
          verifiedModifiers.push({ name: foundMod.name, price: foundMod.price });
          modifiersCost += foundMod.price;
        }
      }
    }

    const itemTotal = (unitPrice + modifiersCost) * qty;
    subtotal += itemTotal;

    verifiedItems.push({
      menuItemId: menuItem._id,
      name: menuItem.name,
      price: unitPrice,
      qty,
      variantName,
      variantPrice,
      selectedModifiers: verifiedModifiers,
      notes: String(item.notes || '').slice(0, 200),
      itemTotal,
      kitchenStatus: 'queued'
    });
  }

  const tax = Math.round((subtotal * (settings.taxPercent || 0)) / 100);
  const serviceCharge = orderType === 'dine_in' ? Math.round((subtotal * (settings.serviceChargePercent || 0)) / 100) : 0;

  let deliveryFee = 0;
  let zone = null;
  if (orderType === 'delivery') {
    deliveryFee = settings.defaultDeliveryFee ?? 150;
    if (settings.zones?.length) {
      zone = findZone(settings, deliveryArea);
      if (!zone && enforceZone) throw new Error('Sorry, we do not currently deliver to the selected area.');
      if (zone && zone.fee !== undefined) deliveryFee = zone.fee;
    }
  }

  const finalDiscount = Math.max(0, Math.min(Number(discountAmount || 0), subtotal));
  const total = Math.max(0, subtotal - finalDiscount + tax + serviceCharge + deliveryFee);

  return { verifiedItems, subtotal, discount: finalDiscount, tax, serviceCharge, deliveryFee, total, zone, settings };
};
