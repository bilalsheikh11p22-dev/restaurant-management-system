import React, { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('rms_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('rms_token') || '');
  const [loading, setLoading] = useState(false);

  const login = async (email, password) => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Login failed');

      setUser(data.user);
      setToken(data.token);
      localStorage.setItem('rms_user', JSON.stringify(data.user));
      localStorage.setItem('rms_token', data.token);
      return data;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    setUser(null);
    setToken('');
    localStorage.removeItem('rms_user');
    localStorage.removeItem('rms_token');
  };

  // Demo quick-switcher: compiled out of production builds (import.meta.env.DEV is false there).
  // Opt in locally with VITE_DEMO_LOGIN=true and demo credentials in .env.local - nothing is hard-coded here.
  const switchRole = async (targetRole) => {
    if (import.meta.env.DEV && import.meta.env.VITE_DEMO_LOGIN === 'true') {
      const email = import.meta.env[`VITE_DEMO_${targetRole.toUpperCase()}_EMAIL`];
      const pass = import.meta.env[`VITE_DEMO_${targetRole.toUpperCase()}_PASSWORD`];
      if (email && pass) return login(email, pass);
    }
    throw new Error('Demo login is disabled');
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout, switchRole }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
