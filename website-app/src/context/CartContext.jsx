import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useCustomer } from './CustomerContext';

const CartContext = createContext();
const KEY = 'rms_cart';

const load = () => {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
};

export const CartProvider = ({ children }) => {
  const [cartItems, setCartItems] = useState(load);
  const [toast, setToast] = useState('');
  const { customer } = useCustomer();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const pending = useRef(null); // item waiting for the customer to sign in

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(cartItems)); } catch { /* storage unavailable */ } }, [cartItems]);
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(''), 2200); return () => clearTimeout(t); }, [toast]);

  // All updates are immutable (safe under React StrictMode double-invocation).
  const doAdd = useCallback((item, variant = null, selectedModifiers = [], notes = '', qty = 1) => {
    const id = item._id || item.menuItemId;
    const basePrice = variant ? variant.price : item.basePrice;
    const unitPrice = basePrice + selectedModifiers.reduce((s, m) => s + (m.price || 0), 0);
    const sig = JSON.stringify(selectedModifiers.map((m) => m.name).sort());
    setCartItems((prev) => {
      const idx = prev.findIndex((c) => c.menuItemId === id && c.variantName === (variant?.name || '') && c.notes === notes && JSON.stringify((c.selectedModifiers || []).map((m) => m.name).sort()) === sig);
      if (idx > -1) {
        return prev.map((c, i) => (i === idx ? { ...c, qty: Math.min(50, c.qty + qty), itemTotal: Math.min(50, c.qty + qty) * c.unitPrice } : c));
      }
      return [...prev, {
        menuItemId: id, name: item.name, image: item.image, price: basePrice,
        variantName: variant?.name || '', variantPrice: variant?.price || 0,
        selectedModifiers, unitPrice, qty, notes, itemTotal: unitPrice * qty
      }];
    });
    setToast(`${item.name} added to your order`);
  }, []);

  // Logged in -> add to cart. Not logged in -> remember the dish and send the visitor to the login page.
  const addToCart = useCallback((item, variant = null, selectedModifiers = [], notes = '', qty = 1) => {
    if (!customer) {
      pending.current = [item, variant, selectedModifiers, notes, qty];
      setToast('Please sign in to add items to your order');
      navigate('/login', { state: { from: pathname, reason: 'cart' } });
      return false;
    }
    doAdd(item, variant, selectedModifiers, notes, qty);
    return true;
  }, [customer, navigate, pathname, doAdd]);

  // After sign-in, add the dish the visitor originally picked.
  useEffect(() => {
    if (customer && pending.current) { const args = pending.current; pending.current = null; doAdd(...args); }
  }, [customer, doAdd]);
  // Visitor left the login page without signing in -> forget the pending dish.
  useEffect(() => { if (!customer && pathname !== '/login') pending.current = null; }, [pathname, customer]);

  const updateQuantity = useCallback((index, delta) => {
    setCartItems((prev) => prev.flatMap((c, i) => {
      if (i !== index) return [c];
      const qty = Math.min(50, c.qty + delta);
      return qty <= 0 ? [] : [{ ...c, qty, itemTotal: qty * c.unitPrice }];
    }));
  }, []);

  const removeFromCart = useCallback((index) => setCartItems((prev) => prev.filter((_, i) => i !== index)), []);
  const clearCart = useCallback(() => setCartItems([]), []);

  const cartSubtotal = cartItems.reduce((s, i) => s + (i.itemTotal || 0), 0);
  const cartItemCount = cartItems.reduce((s, i) => s + (i.qty || 0), 0);

  return (
    <CartContext.Provider value={{ cartItems, addToCart, updateQuantity, removeFromCart, clearCart, cartSubtotal, cartItemCount, toast }}>
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => useContext(CartContext);
