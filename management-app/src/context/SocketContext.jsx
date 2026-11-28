import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { API_URL } from '../lib/apiBase';

const SocketContext = createContext();

export const SocketProvider = ({ children }) => {
  const { user, token } = useAuth();
  const [socket, setSocket] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [audioEnabled, setAudioEnabled] = useState(true);

  // Play synthetic chime using Web Audio API
  const playAlertChime = (type = 'standard') => {
    if (!audioEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type === 'urgent' ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(type === 'urgent' ? 880 : 587.33, ctx.currentTime); // D5 or A5
      osc.frequency.exponentialRampToValueAtTime(type === 'urgent' ? 440 : 880, ctx.currentTime + 0.3);

      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    } catch (e) {
      console.warn('Audio chime could not play:', e);
    }
  };

  useEffect(() => {
    if (!user || !token) { setSocket(null); return undefined; }
    // The server derives role/user rooms from this verified JWT - the client cannot claim a role.
    const newSocket = io(API_URL || window.location.origin, {
      reconnectionAttempts: 3,
      transports: ['websocket', 'polling'],
      auth: { token }
    });

    newSocket.on('connect', () => {
      console.log('Socket connected:', newSocket.id);
    });

    // Handle global real-time events with sound chimes
    newSocket.on('order:new', (order) => {
      playAlertChime('standard');
      addNotification({
        id: Date.now(),
        title: 'New Order Received',
        message: `${order.orderNumber} (${order.orderType.toUpperCase()}) - Rs. ${order.total}`,
        type: 'order'
      });
    });

    newSocket.on('kitchen:ready', (data) => {
      playAlertChime('standard');
      addNotification({
        id: Date.now(),
        title: 'Order Ready in Kitchen!',
        message: `Order #${data.orderNumber} for Table ${data.tableName || 'N/A'} is ready to serve.`,
        type: 'kitchen'
      });
    });

    newSocket.on('service-request:new', (req) => {
      playAlertChime('urgent');
      addNotification({
        id: Date.now(),
        title: `Service Request @ Table ${req.tableName}!`,
        message: `Request: ${req.requestType.replace('_', ' ').toUpperCase()} ${req.note ? `("${req.note}")` : ''}`,
        type: 'service'
      });
    });

    newSocket.on('delivery:assignment-offered', (offer) => {
      playAlertChime('urgent');
      addNotification({
        id: Date.now(),
        title: 'New Delivery Job Offered!',
        message: `Order ${offer.orderNumber} to ${offer.deliveryArea} - Rs. ${offer.total}`,
        type: 'delivery'
      });
    });

    newSocket.on('delivery:assignment-required', (data) => {
      playAlertChime('urgent');
      addNotification({
        id: Date.now(),
        title: 'Manual Rider Assignment Required',
        message: `Order ${data.orderNumber} could not be automatically assigned.`,
        type: 'warning'
      });
    });

    newSocket.on('inventory:low-stock', (data) => {
      addNotification({
        id: Date.now(),
        title: 'Low Stock Alert',
        message: `${data.name} is low on stock (${data.currentQty} ${data.unit} remaining)`,
        type: 'inventory'
      });
    });

    newSocket.on('bill:cash-request', (d) => {
      playAlertChime('urgent');
      addNotification({ id: Date.now(), title: `Table ${d.tableName} will pay CASH`, message: `Bill Rs. ${d.amount} is ready at the cashier - collect from the table.`, type: 'service' });
    });
    newSocket.on('bill:paid', (d) => addNotification({ id: Date.now(), title: `Table ${d.tableName} bill paid`, message: `Rs. ${d.amount} received (${d.method}).`, type: 'order' }));
    newSocket.on('refund:approval-required', (d) => addNotification({ id: Date.now(), title: 'Refund needs approval', message: `${d.orderNumber}: Rs. ${d.amount}`, type: 'warning' }));
    newSocket.on('review:new', (d) => addNotification({ id: Date.now(), title: 'New customer review', message: `${d.itemName}: ${d.rating}★`, type: 'review' }));
    newSocket.on('inventory:shortage', (d) => addNotification({ id: Date.now(), title: 'Stock shortage', message: `${d.name} is at ${d.currentQty} ${d.unit} (order ${d.orderNumber})`, type: 'inventory' }));

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [user, token]);

  const addNotification = (notif) => {
    setNotifications(prev => [notif, ...prev.slice(0, 19)]);
  };

  const removeNotification = (id) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const clearNotifications = () => {
    setNotifications([]);
  };

  return (
    <SocketContext.Provider value={{
      socket,
      notifications,
      removeNotification,
      clearNotifications,
      audioEnabled,
      setAudioEnabled,
      playAlertChime
    }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => useContext(SocketContext);
