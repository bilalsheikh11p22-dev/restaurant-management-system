import mongoose from 'mongoose';

const restaurantSettingsSchema = new mongoose.Schema({
  name: { type: String, default: 'GourmetHub Fine Dining & Delivery' },
  tagline: { type: String, default: 'Freshly Prepared, Delivered Fast or Served with Love' },
  address: { type: String, default: '12-Commercial Area, Phase 5, DHA' },
  phone: { type: String, default: '+92 300 1234567' },
  email: { type: String, default: 'support@gourmethub.com' },
  currency: { type: String, default: 'PKR' },
  currencySymbol: { type: String, default: 'Rs.' },
  taxPercent: { type: Number, default: 5 }, // 5%
  serviceChargePercent: { type: Number, default: 2 }, // 2% for dine-in
  defaultDeliveryFee: { type: Number, default: 150 },
  minOrderAmount: { type: Number, default: 500 },
  openingTime: { type: String, default: '11:00' },
  closingTime: { type: String, default: '23:30' },
  timezone: { type: String, default: 'Asia/Karachi' },
  qrSiteUrl: { type: String, default: 'http://localhost:3002' }, // public address of the QR ordering app (used inside printed QR codes)
  isOnlineOrderingOpen: { type: Boolean, default: true },
  onlinePaymentEnabled: { type: Boolean, default: true }, // simulated gateway until a real provider is wired
  purchaseApprovalRequired: { type: Boolean, default: false },
  refundApprovalLimit: { type: Number, default: 1000 },   // cashier refunds above this need manager approval
  maxCashierDiscountPercent: { type: Number, default: 10 },
  maxAssignmentAttempts: { type: Number, default: 3 },
  deliveryOtpRequired: { type: Boolean, default: false },
  blockOrdersOnStockShortage: { type: Boolean, default: false },
  allowReviewEdit: { type: Boolean, default: true },
  allowReviewDelete: { type: Boolean, default: true },
  helpfulVotesEnabled: { type: Boolean, default: true },
  aboutTitle: { type: String, default: 'A table that tells a story' },
  aboutText: { type: String, default: 'GourmetHub began with a simple idea: honest ingredients, unhurried cooking and warm hospitality. Every plate leaves our kitchen the way we would serve it to family.' },
  openingHoursText: { type: String, default: 'Daily 11:00 AM - 11:30 PM' },
  mapEmbedUrl: { type: String },
  socials: { instagram: String, facebook: String, whatsapp: String },
  autoDeliveryAssignment: { type: Boolean, default: true },
  maxRiderActiveJobs: { type: Number, default: 3 },
  deliveryAssignmentTimeoutSeconds: { type: Number, default: 45 },
  zones: [{
    name: { type: String },
    fee: { type: Number, default: 150 },
    estimatedMinutes: { type: Number, default: 35 },
    isActive: { type: Boolean, default: true },
    minOrderAmount: { type: Number }
  }],
  heroBanners: [{
    title: { type: String },
    subtitle: { type: String },
    image: { type: String },
    badge: { type: String }
  }]
}, { timestamps: true });

export const RestaurantSettings = mongoose.model('RestaurantSettings', restaurantSettingsSchema);
