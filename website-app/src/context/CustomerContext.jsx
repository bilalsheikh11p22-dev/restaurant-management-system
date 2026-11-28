import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, CUSTOMER_TOKEN_KEY } from '../lib/apiBase';

const Ctx = createContext({ customer: null });
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* storage blocked */ } };

/** Optional customer account. Guest checkout keeps working when nobody is signed in. */
export const CustomerProvider = ({ children }) => {
  const [customer, setCustomer] = useState(() => { try { return JSON.parse(read('rms_customer') || 'null'); } catch { return null; } });

  const accept = (d) => { write(CUSTOMER_TOKEN_KEY, d.token); write('rms_customer', JSON.stringify(d.customer)); setCustomer(d.customer); return d.customer; };

  const login = useCallback(async (identifier, password) => accept(await api('/public/customer/login', { method: 'POST', body: { identifier, password } })), []);
  const register = useCallback(async (form) => accept(await api('/public/customer/register', { method: 'POST', body: form })), []);
  const logout = useCallback(() => { write(CUSTOMER_TOKEN_KEY, ''); write('rms_customer', ''); setCustomer(null); }, []);

  // refresh the profile / drop a dead session
  useEffect(() => {
    if (!read(CUSTOMER_TOKEN_KEY)) return;
    api('/customer/me').then((d) => { write('rms_customer', JSON.stringify(d.customer)); setCustomer(d.customer); }).catch(() => logout());
  }, [logout]);

  return <Ctx.Provider value={{ customer, login, register, logout }}>{children}</Ctx.Provider>;
};

export const useCustomer = () => useContext(Ctx);
