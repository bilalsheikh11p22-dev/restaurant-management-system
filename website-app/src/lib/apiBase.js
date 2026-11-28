// Set VITE_API_URL when this site is hosted separately from the API. In development Vite proxies /api.
export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export const assetUrl = (u) => (u && u.startsWith('/uploads') ? `${API_URL}${u}` : u);

export const CUSTOMER_TOKEN_KEY = 'rms_customer_token';
const customerToken = () => { try { return localStorage.getItem(CUSTOMER_TOKEN_KEY) || ''; } catch { return ''; } };

export const api = async (path, { method = 'GET', body } = {}) => {
  const t = customerToken();
  const headers = { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(t ? { Authorization: `Bearer ${t}` } : {}) };
  const res = await fetch(`${API_URL}/api/v1${path}`, {
    method,
    headers: Object.keys(headers).length ? headers : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    const err = new Error(data.message || 'Something went wrong. Please try again.');
    err.code = data.errorCode;
    throw err;
  }
  return data;
};

export const FALLBACK_IMG = 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=900&q=70';
