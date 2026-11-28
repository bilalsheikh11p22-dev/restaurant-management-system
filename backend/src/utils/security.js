import crypto from 'crypto';

export const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

/** Generate an unguessable public token. Only the hash is stored in the DB. */
export const newPublicToken = () => {
  const raw = crypto.randomBytes(24).toString('hex');
  return { raw, hash: sha256(raw) };
};

export const clientIp = (req) =>
  (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';

/** Tiny in-memory sliding-window rate limiter (no external dependency). */
export const rateLimit = ({ windowMs = 60_000, max = 100, message = 'Too many requests, please slow down.', keyPrefix = '' } = {}) => {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
  }, windowMs).unref();

  return (req, res, next) => {
    const key = `${keyPrefix}:${clientIp(req)}`;
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.reset <= now) {
      entry = { count: 0, reset: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    res.setHeader('X-RateLimit-Limit', max);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, max - entry.count));
    if (entry.count > max) {
      res.setHeader('Retry-After', Math.ceil((entry.reset - now) / 1000));
      return res.status(429).json({ success: false, message });
    }
    next();
  };
};

/** Minimal security headers (helmet-style, dependency free). */
export const securityHeaders = (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }
  res.removeHeader('X-Powered-By');
  next();
};

export const allowedOrigins = () =>
  (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:3001,http://localhost:3002')
    .split(',').map((s) => s.trim()).filter(Boolean);

export const corsOptions = {
  origin: (origin, cb) => {
    if (!origin) return cb(null, true); // curl, server-to-server, same-origin proxy
    if (allowedOrigins().includes(origin)) return cb(null, true);
    return cb(new Error('Origin not allowed by CORS'));
  },
  credentials: true
};

/** Opening-hours check in the restaurant's timezone. Supports overnight windows (e.g. 18:00 - 02:00). */
export const isWithinBusinessHours = (opening = '00:00', closing = '23:59', timeZone = 'Asia/Karachi', now = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(now);
  const toMin = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const cur = toMin(parts);
  const o = toMin(opening);
  const c = toMin(closing);
  return o <= c ? cur >= o && cur <= c : cur >= o || cur <= c;
};
