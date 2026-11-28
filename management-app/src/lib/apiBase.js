// When this frontend is deployed on its own domain, set VITE_API_URL (e.g. https://api.yourdomain.com).
// In development the Vite proxy handles /api and /socket.io, so the value stays empty.
export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export const assetUrl = (u) => (u && u.startsWith('/uploads') ? `${API_URL}${u}` : u);

if (API_URL && typeof window !== 'undefined' && !window.__rmsFetchPatched) {
  const original = window.fetch.bind(window);
  window.fetch = (input, init) =>
    original(typeof input === 'string' && input.startsWith('/api') ? `${API_URL}${input}` : input, init);
  window.__rmsFetchPatched = true;
}

/** Authenticated JSON helper used by the newer panels. */
export const apiFetch = async (path, { method = 'GET', body } = {}) => {
  const token = localStorage.getItem('rms_token');
  const res = await fetch(`/api/v1${path}`, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) throw new Error(data.message || `Request failed (${res.status})`);
  return data;
};

export const downloadFile = async (path, filename) => {
  const token = localStorage.getItem('rms_token');
  const res = await fetch(`/api/v1${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error('Download failed');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

// All three apps can live on one domain: website at /, this app at /admin, QR ordering at /qr.
export const WEBSITE_URL = (import.meta.env.VITE_WEBSITE_URL || (import.meta.env.PROD ? window.location.origin : '')).replace(/\/$/, '');
export const QR_URL = (import.meta.env.VITE_QR_URL || (import.meta.env.PROD ? `${window.location.origin}/qr` : '')).replace(/\/$/, '');
