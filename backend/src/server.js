import http from 'http';
import path from 'path';
import { Server } from 'socket.io';
import dotenv from 'dotenv';
dotenv.config();

import { connectDB } from './config/db.js';
import { initSocket } from './services/socketService.js';
import { startDeliveryScheduler } from './services/deliveryService.js';
import { allowedOrigins } from './utils/security.js';
import { UPLOAD_DIR } from './controllers/reviewController.js';
import { seedDatabaseIfNeeded, seedExtrasIfNeeded, seedDemoCustomerIfNeeded } from './seed.js';
import app from './app.js';

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: (origin, cb) => cb(null, !origin || allowedOrigins().includes(origin)), methods: ['GET', 'POST'] }
});
initSocket(io);

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();
  await seedDatabaseIfNeeded();
  await seedExtrasIfNeeded();
  await seedDemoCustomerIfNeeded();
  startDeliveryScheduler();

  server.listen(PORT, () => {
    console.log(`\n======================================================`);
    console.log(`RMS Backend Server running on http://localhost:${PORT}`);
    console.log(`Socket.IO Real-Time Engine Active`);
    console.log(`Uploads: ${path.resolve(UPLOAD_DIR)}`);
    console.log(`======================================================\n`);
  });
};

startServer();
