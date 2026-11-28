import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';
dotenv.config();

import { ensureJwtSecret } from './middleware/auth.js';
import { securityHeaders, rateLimit, corsOptions } from './utils/security.js';
import { UPLOAD_DIR } from './controllers/reviewController.js';

import authRoutes from './routes/authRoutes.js';
import menuRoutes from './routes/menuRoutes.js';
import tableRoutes from './routes/tableRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import kitchenRoutes from './routes/kitchenRoutes.js';
import serviceRequestRoutes from './routes/serviceRequestRoutes.js';
import deliveryRoutes from './routes/deliveryRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import operationsRoutes from './routes/operationsRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import purchasingRoutes from './routes/purchasingRoutes.js';
import customerRoutes from './routes/customerRoutes.js';

ensureJwtSecret();

const app = express();
app.set('trust proxy', 1);

app.use(securityHeaders);
// Same-origin requests (frontends and API on one domain): drop the Origin header so CORS lets them through.
app.use((req, res, next) => {
  const o = req.headers.origin;
  if (o && req.headers.host && (o === `https://${req.headers.host}` || o === `http://${req.headers.host}`)) delete req.headers.origin;
  next();
});
app.use(cors(corsOptions));
app.use(express.json({ limit: '6mb' })); // review photos are sent as small base64 images (validated in the controller)
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use('/api', rateLimit({ windowMs: 60_000, max: 600, keyPrefix: 'global' }));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d', index: false, dotfiles: 'deny' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'UP', message: 'Restaurant Management System API is running smoothly' });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/menu', menuRoutes);
app.use('/api/v1', tableRoutes);
app.use('/api/v1', orderRoutes);
app.use('/api/v1/kitchen', kitchenRoutes);
app.use('/api/v1', serviceRequestRoutes);
app.use('/api/v1', deliveryRoutes);
app.use('/api/v1/inventory', inventoryRoutes);
app.use('/api/v1/purchasing', purchasingRoutes);
app.use('/api/v1', reviewRoutes);
app.use('/api/v1', customerRoutes);
app.use('/api/v1', operationsRoutes);

app.use('/api', (req, res) => res.status(404).json({ success: false, message: 'Endpoint not found' }));

// Error handling middleware - never leak stack traces in production
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error('Unhandled Server Error:', err);
  const status = err.status || (err.message === 'Origin not allowed by CORS' ? 403 : err.type === 'entity.too.large' ? 413 : 500);
  res.status(status).json({
    success: false,
    message: process.env.NODE_ENV === 'production' && status === 500 ? 'Internal Server Error' : err.message || 'Internal Server Error'
  });
});

export default app;
