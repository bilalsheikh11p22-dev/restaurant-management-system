export const money = (n, symbol = 'Rs.') => `${symbol} ${Number(n || 0).toLocaleString('en-US')}`;
export const timeAgo = (d) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(d).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24); if (days < 30) return `${days} d ago`;
  return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};
// remember the orders placed from this browser (no customer account needed)
const KEY = 'rms_my_orders';
export const rememberOrder = (o) => {
  const list = JSON.parse(localStorage.getItem(KEY) || '[]').filter((x) => x.token !== o.token);
  localStorage.setItem(KEY, JSON.stringify([{ ...o, placedAt: new Date().toISOString() }, ...list].slice(0, 20)));
};
export const myOrders = () => JSON.parse(localStorage.getItem(KEY) || '[]');
