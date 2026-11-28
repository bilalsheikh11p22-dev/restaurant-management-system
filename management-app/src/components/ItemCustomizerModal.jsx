import React, { useState } from 'react';
import { X, Plus, Minus, Check } from 'lucide-react';

export const ItemCustomizerModal = ({ item, isOpen, onClose, onAddToCart }) => {
  if (!isOpen || !item) return null;

  const [selectedVariant, setSelectedVariant] = useState(
    item.variants && item.variants.length > 0 ? item.variants[0] : null
  );
  const [selectedModifiers, setSelectedModifiers] = useState([]);
  const [notes, setNotes] = useState('');
  const [qty, setQty] = useState(1);

  const toggleModifier = (mod) => {
    if (selectedModifiers.some(m => m.name === mod.name)) {
      setSelectedModifiers(selectedModifiers.filter(m => m.name !== mod.name));
    } else {
      setSelectedModifiers([...selectedModifiers, mod]);
    }
  };

  const basePrice = selectedVariant ? selectedVariant.price : item.basePrice;
  const modifiersCost = selectedModifiers.reduce((sum, m) => sum + (m.price || 0), 0);
  const unitPrice = basePrice + modifiersCost;
  const total = unitPrice * qty;

  const handleSubmit = (e) => {
    e.preventDefault();
    onAddToCart(item, selectedVariant, selectedModifiers, notes, qty);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        {/* Header with image */}
        <div className="relative h-48 bg-slate-100">
          <img
            src={item.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600'}
            alt={item.name}
            className="w-full h-full object-cover"
          />
          <button
            onClick={onClose}
            className="absolute top-3 right-3 p-2 bg-white/80 hover:bg-white text-slate-800 rounded-full shadow-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          <h3 className="text-xl font-bold text-slate-900">{item.name}</h3>
          <p className="text-sm text-slate-500 mt-1">{item.description}</p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            {/* Variants */}
            {item.variants && item.variants.length > 0 && (
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Select Size / Variant
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {item.variants.map((variant) => {
                    const isSelected = selectedVariant?.name === variant.name;
                    return (
                      <button
                        key={variant.name}
                        type="button"
                        onClick={() => setSelectedVariant(variant)}
                        className={`flex items-center justify-between p-3 rounded-xl border text-sm font-medium transition-all ${
                          isSelected
                            ? 'border-brand-500 bg-brand-50/50 text-brand-700 ring-2 ring-brand-500/20'
                            : 'border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <span>{variant.name}</span>
                        <span className="font-bold">Rs. {variant.price}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Modifiers */}
            {item.modifiers && item.modifiers.length > 0 && (
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Optional Add-ons & Modifiers
                </label>
                <div className="space-y-2">
                  {item.modifiers.map((mod) => {
                    const isChecked = selectedModifiers.some(m => m.name === mod.name);
                    return (
                      <label
                        key={mod.name}
                        onClick={() => toggleModifier(mod)}
                        className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer text-sm transition-all ${
                          isChecked
                            ? 'border-brand-500 bg-brand-50/40 text-slate-900'
                            : 'border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                            isChecked ? 'bg-brand-600 border-brand-600 text-white' : 'border-slate-300 bg-white'
                          }`}>
                            {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </div>
                          <span>{mod.name}</span>
                        </div>
                        <span className="font-semibold text-slate-700">+Rs. {mod.price}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Special Notes */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Special Instructions (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Extra spicy, sauce on the side, no onion"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>

            {/* Quantity and Add to Cart */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
              <div className="flex items-center border border-slate-200 rounded-xl bg-slate-50">
                <button
                  type="button"
                  onClick={() => setQty(Math.max(1, qty - 1))}
                  className="p-2.5 text-slate-600 hover:text-slate-900 transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-3 font-bold text-slate-900 text-sm">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty(qty + 1)}
                  className="p-2.5 text-slate-600 hover:text-slate-900 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="submit"
                className="flex-1 py-3 px-6 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow-md shadow-brand-500/25 transition-all flex items-center justify-between"
              >
                <span>Add to Cart</span>
                <span>Rs. {total}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
