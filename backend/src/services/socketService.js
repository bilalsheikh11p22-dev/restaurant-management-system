import { createHash } from 'crypto';
import { verifyToken } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { allowedOrigins } from '../utils/security.js';

let ioInstance = null;
const hash = (v) => createHash('sha256').update(String(v)).digest('hex');

export const initSocket = (io) => {
  ioInstance = io;

  // Optional authentication: staff pass their JWT, public (QR / tracking) sockets do not.
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next();
    try {
      const decoded = verifyToken(token);
      const user = await User.findById(decoded.id).select('role isActive');
      if (user?.isActive) socket.data.user = { id: String(user._id), role: user.role };
    } catch (_) { /* treat as anonymous */ }
    next();
  });

  io.on('connection', (socket) => {
    const staff = socket.data.user;
    // Staff rooms come ONLY from the verified token - never from client-supplied role/userId.
    if (staff) {
      socket.join(`role:${staff.role}`);
      socket.join(`user:${staff.id}`);
    }

    socket.on('join', ({ tableToken, orderToken } = {}) => {
      if (tableToken && typeof tableToken === 'string') socket.join(`table:${tableToken}`);
      // customers hold the raw tracking token; rooms are keyed by its hash (what the DB stores)
      if (orderToken && typeof orderToken === 'string') socket.join(`order:${hash(orderToken)}`);
    });
  });

  return ioInstance;
};

export const getIO = () => ioInstance;

export const emitEvent = (target, event, data) => {
  if (!ioInstance) return;
  if (target === 'all') {
    // Never broadcast to anonymous public sockets: only authenticated staff rooms.
    for (const room of ['owner', 'manager', 'cashier', 'kitchen', 'waiter', 'rider']) {
      ioInstance.to(`role:${room}`).emit(event, data);
    }
  } else {
    ioInstance.to(target).emit(event, data);
  }
};

export const socketCorsOrigins = allowedOrigins;
