import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../lib/apiBase';

const Ctx = createContext({ settings: null, ratings: null, loading: true });

export const SettingsProvider = ({ children }) => {
  const [settings, setSettings] = useState(null);
  const [ratings, setRatings] = useState({ items: {}, restaurant: { average: 0, count: 0 } });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api('/settings'), api('/public/reviews/ratings')])
      .then(([s, r]) => { setSettings(s.settings); setRatings(r); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return <Ctx.Provider value={{ settings, ratings, loading }}>{children}</Ctx.Provider>;
};
export const useSettings = () => useContext(Ctx);
