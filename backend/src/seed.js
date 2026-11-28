import { User } from './models/User.js';
import { RestaurantSettings } from './models/RestaurantSettings.js';
import { Category } from './models/Category.js';
import { MenuItem } from './models/MenuItem.js';
import { Table } from './models/Table.js';
import { Ingredient } from './models/Ingredient.js';
import { Recipe } from './models/Recipe.js';
import { Expense } from './models/Expense.js';
import { Reservation } from './models/Reservation.js';
import { Supplier } from './models/Supplier.js';
import { Review } from './models/Review.js';
import { Order } from './models/Order.js';
import { MenuItem as MenuItemModel } from './models/MenuItem.js';
import { Ingredient as IngredientModel } from './models/Ingredient.js';
import { newPublicToken } from './utils/security.js';

export const seedDatabaseIfNeeded = async () => {
  const userCount = await User.countDocuments();
  if (userCount > 0) {
    console.log('Database already has records, skipping initial seed.');
    return;
  }

  console.log('Seeding initial data into database...');

  // 1. Staff Users
  const users = await User.create([
    {
      name: 'Umar Sheikh (Owner)',
      email: 'owner@restaurant.com',
      password: 'Owner123!',
      role: 'owner',
      phone: '+92 300 1112233',
      permissions: ['all']
    },
    {
      name: 'Farhan Ali (Manager)',
      email: 'manager@restaurant.com',
      password: 'Manager123!',
      role: 'manager',
      phone: '+92 301 2223344',
      permissions: ['operations', 'inventory', 'reports']
    },
    {
      name: 'Ayesha Khan (Cashier)',
      email: 'cashier@restaurant.com',
      password: 'Cashier123!',
      role: 'cashier',
      phone: '+92 302 3334455',
      permissions: ['pos', 'billing']
    },
    {
      name: 'Chef Tariq (Kitchen Lead)',
      email: 'chef@restaurant.com',
      password: 'Kitchen123!',
      role: 'kitchen',
      phone: '+92 303 4445566',
      permissions: ['kds']
    },
    {
      name: 'Bilal Ahmed (Senior Waiter)',
      email: 'waiter@restaurant.com',
      password: 'Waiter123!',
      role: 'waiter',
      phone: '+92 304 5556677',
      permissions: ['service']
    },
    {
      name: 'Kamran Raza (Fast Rider)',
      email: 'rider@restaurant.com',
      password: 'Rider123!',
      role: 'rider',
      phone: '+92 305 6667788',
      permissions: ['delivery'],
      onShift: true,
      currentWorkload: 0
    }
  ]);

  const waiterUser = users.find(u => u.role === 'waiter');

  // 2. Settings
  await RestaurantSettings.create({
    name: 'GourmetHub Fine Dining & Delivery',
    tagline: 'Artisanal Flavors, Fast Table Service & Express Delivery',
    address: 'Plot 45-C, Commercial Lane 4, Phase 6, DHA, Lahore',
    phone: '+92 42 35891234',
    email: 'info@gourmethub.pk',
    currency: 'PKR',
    currencySymbol: 'Rs.',
    taxPercent: 5,
    serviceChargePercent: 2,
    defaultDeliveryFee: 150,
    minOrderAmount: 500,
    openingTime: '11:00',
    closingTime: '23:30',
    isOnlineOrderingOpen: true,
    autoDeliveryAssignment: true,
    maxRiderActiveJobs: 3,
    zones: [
      { name: 'DHA Phase 1-5', fee: 150, estimatedMinutes: 30, isActive: true },
      { name: 'DHA Phase 6-8', fee: 200, estimatedMinutes: 35, isActive: true },
      { name: 'Gulberg & Cantt', fee: 250, estimatedMinutes: 45, isActive: true },
      { name: 'Johar Town / Model Town', fee: 300, estimatedMinutes: 50, isActive: true }
    ],
    heroBanners: [
      {
        title: 'Artisanal Smash Burgers & Steaks',
        subtitle: 'Sizzling prime beef, melted aged cheddar, and house-made sauces.',
        badge: 'Top Rated 4.9'
      },
      {
        title: 'Authentic Wood-Fired Crust Pizzas',
        subtitle: 'Slow-fermented dough topped with fresh mozzarella and Italian herbs.',
        badge: 'Chef Special'
      }
    ]
  });

  // 3. Categories
  const categories = await Category.create([
    { name: 'Gourmet Burgers', slug: 'burgers', displayOrder: 1, image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600' },
    { name: 'Artisan Pizzas', slug: 'pizzas', displayOrder: 2, image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=600' },
    { name: 'Steaks & Mains', slug: 'steaks', displayOrder: 3, image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=600' },
    { name: 'Sides & Fries', slug: 'sides', displayOrder: 4, image: 'https://images.unsplash.com/photo-1576107232684-1279f3908594?w=600' },
    { name: 'Beverages & Mocktails', slug: 'beverages', displayOrder: 5, image: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=600' },
    { name: 'Desserts', slug: 'desserts', displayOrder: 6, image: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=600' }
  ]);

  const catBurgers = categories[0]._id;
  const catPizzas = categories[1]._id;
  const catSteaks = categories[2]._id;
  const catSides = categories[3]._id;
  const catDrinks = categories[4]._id;
  const catDesserts = categories[5]._id;

  // 4. Menu Items
  const menuItems = await MenuItem.create([
    {
      name: 'Truffle Smash Beef Burger',
      categoryId: catBurgers,
      description: 'Double smashed Australian Angus beef patties, caramelized onions, Swiss truffle mayo on toasted brioche.',
      image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600',
      basePrice: 950,
      isAvailable: true,
      isFeatured: true,
      prepTimeMinutes: 12,
      variants: [
        { name: 'Single Patty', price: 950 },
        { name: 'Double Patty Deluxe', price: 1250 }
      ],
      modifiers: [
        { name: 'Extra Melted Cheddar', price: 120 },
        { name: 'Crispy Beef Bacon', price: 180 },
        { name: 'Pickled Jalapenos', price: 60 }
      ]
    },
    {
      name: 'Smokey Chipotle Crunch Burger',
      categoryId: catBurgers,
      description: 'Golden fried chicken breast tossed in chipotle honey glaze, purple slaw, and dill pickles.',
      image: 'https://images.unsplash.com/photo-1625813506062-0aeb1d7a094b?w=600',
      basePrice: 750,
      isAvailable: true,
      isFeatured: true,
      prepTimeMinutes: 10,
      modifiers: [
        { name: 'Add Cheese Slice', price: 90 },
        { name: 'Extra Chipotle Sauce', price: 60 }
      ]
    },
    {
      name: 'Pepperoni & Hot Honey Pizza',
      categoryId: catPizzas,
      description: 'San Marzano tomato base, aged mozzarella, artisanal beef pepperoni slices finished with spicy wildflower hot honey.',
      image: 'https://images.unsplash.com/photo-1628840042765-356cda07504e?w=600',
      basePrice: 1550,
      isAvailable: true,
      isFeatured: true,
      prepTimeMinutes: 18,
      variants: [
        { name: 'Medium 10-inch', price: 1550 },
        { name: 'Large 14-inch', price: 2150 }
      ],
      modifiers: [
        { name: 'Stuffed Garlic Crust', price: 250 },
        { name: 'Extra Mozzarella Cheese', price: 200 }
      ]
    },
    {
      name: 'BBQ Smoked Chicken Pizza',
      categoryId: catPizzas,
      description: 'Smoked pulled chicken breast, charred red onions, bell peppers, mozzarella and tangy smoky BBQ drizzle.',
      image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=600',
      basePrice: 1450,
      isAvailable: true,
      isFeatured: false,
      prepTimeMinutes: 15,
      variants: [
        { name: 'Medium 10-inch', price: 1450 },
        { name: 'Large 14-inch', price: 1980 }
      ]
    },
    {
      name: 'Prime Angus Ribeye Steak (300g)',
      categoryId: catSteaks,
      description: 'Char-grilled prime ribeye steak served with garlic herb butter, roasted seasonal vegetables and mashed potatoes.',
      image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=600',
      basePrice: 3450,
      isAvailable: true,
      isFeatured: true,
      prepTimeMinutes: 22,
      modifiers: [
        { name: 'Creamy Mushroom Sauce', price: 220 },
        { name: 'Black Peppercorn Sauce', price: 200 }
      ]
    },
    {
      name: 'Loaded Truffle Parmesan Fries',
      categoryId: catSides,
      description: 'Hand-cut crispy Idaho potato fries tossed with Italian white truffle oil, rosemary sea salt and aged parmesan shavings.',
      image: 'https://images.unsplash.com/photo-1576107232684-1279f3908594?w=600',
      basePrice: 520,
      isAvailable: true,
      prepTimeMinutes: 8
    },
    {
      name: 'Electric Mint Lemonade',
      categoryId: catDrinks,
      description: 'Crushed garden fresh mint leaves, lemon juice, sparkling soda and organic cane sugar.',
      image: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=600',
      basePrice: 340,
      isAvailable: true,
      prepTimeMinutes: 4
    },
    {
      name: 'Belgian Molten Chocolate Lava Cake',
      categoryId: catDesserts,
      description: 'Warm dark chocolate cake with a rich molten center, served with a scoop of French vanilla bean gelato.',
      image: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=600',
      basePrice: 620,
      isAvailable: true,
      isFeatured: true,
      prepTimeMinutes: 10
    }
  ]);

  // 5. Tables with QR Tokens
  await Table.create([
    { tableName: 'T-01', area: 'Main Dining', capacity: 2, status: 'available', activeQrToken: 'qr-table-01', assignedWaiterId: waiterUser?._id },
    { tableName: 'T-02', area: 'Main Dining', capacity: 4, status: 'available', activeQrToken: 'qr-table-02', assignedWaiterId: waiterUser?._id },
    { tableName: 'T-03', area: 'Main Dining', capacity: 4, status: 'available', activeQrToken: 'qr-table-03', assignedWaiterId: waiterUser?._id },
    { tableName: 'T-04', area: 'Main Dining', capacity: 6, status: 'available', activeQrToken: 'qr-table-04', assignedWaiterId: waiterUser?._id },
    { tableName: 'T-05', area: 'Terrace Garden', capacity: 4, status: 'available', activeQrToken: 'qr-table-05', assignedWaiterId: waiterUser?._id },
    { tableName: 'T-06', area: 'Terrace Garden', capacity: 6, status: 'available', activeQrToken: 'qr-table-06', assignedWaiterId: waiterUser?._id },
    { tableName: 'VIP-01', area: 'VIP Lounge', capacity: 8, status: 'available', activeQrToken: 'qr-table-vip-01', assignedWaiterId: waiterUser?._id }
  ]);

  // 6. Ingredients
  const ingredients = await Ingredient.create([
    { name: 'Angus Beef Minced', unit: 'g', currentQty: 18000, reorderLevel: 4000, unitCost: 2.8 },
    { name: 'Fresh Chicken Breast', unit: 'g', currentQty: 14000, reorderLevel: 3000, unitCost: 1.5 },
    { name: 'Artisan Brioche Buns', unit: 'pcs', currentQty: 150, reorderLevel: 30, unitCost: 55 },
    { name: 'Aged Cheddar Cheese', unit: 'g', currentQty: 9500, reorderLevel: 2000, unitCost: 3.2 },
    { name: 'Mozzarella Cheese', unit: 'g', currentQty: 12000, reorderLevel: 2500, unitCost: 2.9 },
    { name: 'Pizza Dough Base', unit: 'pcs', currentQty: 50, reorderLevel: 15, unitCost: 110 },
    { name: 'Beef Pepperoni Slices', unit: 'g', currentQty: 4500, reorderLevel: 1000, unitCost: 4.5 },
    { name: 'Prime Ribeye Steak Cut', unit: 'g', currentQty: 8000, reorderLevel: 2000, unitCost: 6.8 },
    { name: 'Idaho French Fries', unit: 'g', currentQty: 25000, reorderLevel: 5000, unitCost: 0.9 }
  ]);

  // 7. Recipes
  const burgerItem = menuItems.find(m => m.name.includes('Smash Beef'));
  const pizzaItem = menuItems.find(m => m.name.includes('Pepperoni'));

  if (burgerItem) {
    await Recipe.create({
      menuItemId: burgerItem._id,
      name: 'Truffle Smash Burger Recipe',
      ingredients: [
        { ingredientId: ingredients[0]._id, quantity: 180, unit: 'g' }, // beef
        { ingredientId: ingredients[2]._id, quantity: 1, unit: 'pcs' },  // bun
        { ingredientId: ingredients[3]._id, quantity: 40, unit: 'g' }   // cheese
      ]
    });
  }

  if (pizzaItem) {
    await Recipe.create({
      menuItemId: pizzaItem._id,
      name: 'Pepperoni Pizza Recipe',
      ingredients: [
        { ingredientId: ingredients[5]._id, quantity: 1, unit: 'pcs' },  // dough
        { ingredientId: ingredients[4]._id, quantity: 180, unit: 'g' },  // mozzarella
        { ingredientId: ingredients[6]._id, quantity: 80, unit: 'g' }    // pepperoni
      ]
    });
  }

  // 8. Sample Expenses & Reservations
  await Expense.create([
    { title: 'Produce & Vegetable Restock', category: 'Supplies', amount: 8500, paymentMethod: 'Cash', createdBy: 'Manager' },
    { title: 'Electricity & Gas Bill', category: 'Utilities', amount: 45000, paymentMethod: 'Online Bank Transfer', createdBy: 'Owner' }
  ]);

  await Reservation.create([
    {
      guestName: 'Dr. Zeeshan Haider',
      phone: '+92 321 9876543',
      dateTime: new Date(Date.now() + 86400000), // tomorrow
      partySize: 6,
      tableName: 'VIP-01',
      status: 'confirmed',
      notes: 'Anniversary celebration, needs quiet corner and flower setup'
    }
  ]);

  console.log('Seed completed successfully!');
};


/** Runs on every start (idempotent): adds suppliers + demo reviews to databases seeded by older versions. */
export const seedExtrasIfNeeded = async () => {
  if (!(await Supplier.countDocuments())) {
    const suppliers = await Supplier.create([
      { name: 'Fresh Farms Ltd', contactPerson: 'Imran Qureshi', phone: '+92 300 5551001', email: 'orders@freshfarms.pk', address: 'Sabzi Mandi, Lahore', paymentTermsDays: 7 },
      { name: 'Prime Meat Traders', contactPerson: 'Asad Mehmood', phone: '+92 321 5552002', email: 'sales@primemeat.pk', address: 'Meat Market, Lahore', paymentTermsDays: 3 },
      { name: 'Dairy Delight Co.', contactPerson: 'Sana Iqbal', phone: '+92 333 5553003', email: 'hello@dairydelight.pk', address: 'Ferozepur Road, Lahore', paymentTermsDays: 14 }
    ]);
    const ings = await IngredientModel.find();
    for (const ing of ings) {
      const n = ing.name.toLowerCase();
      const sup = /beef|chicken|steak|pepperoni/.test(n) ? suppliers[1] : /cheese|mozzarella|cheddar/.test(n) ? suppliers[2] : suppliers[0];
      await IngredientModel.updateOne({ _id: ing._id }, { supplierId: sup._id, supplierName: sup.name });
    }
    console.log('Seeded suppliers');
  }

  if (!(await Review.countDocuments())) {
    const items = await MenuItemModel.find().limit(8);
    if (items.length < 3) return;
    const people = [
      ['Ayesha Khan', 5, 'Absolutely worth every rupee. Juicy, perfectly seasoned and arrived piping hot.'],
      ['Hamza Malik', 5, 'Best burger in town, the truffle aroma is unreal. Will order again this weekend!'],
      ['Sara Ahmed', 4, 'Beautifully presented and full of flavour. The portion could be slightly larger.'],
      ['Usman Tariq', 5, 'Crust was crisp outside and soft inside. Delivery was on time too.'],
      ['Fatima Noor', 4, 'Lovely dinner with the family. Service was warm and attentive.'],
      ['Bilal Hussain', 3, 'Tasty, but it was a little salty for my liking. Staff were very polite about it.'],
      ['Mariam Siddiqui', 5, 'The dessert was heavenly. Molten centre exactly as promised.'],
      ['Zain Abbas', 4, 'Great steak, cooked medium-rare just as requested.']
    ];
    let i = 0;
    for (const [name, rating, comment] of people) {
      const item = items[i % items.length];
      const { hash } = newPublicToken();
      const isWebsite = i % 2 === 0;
      const order = await Order.create({
        orderNumber: `ORD-DEMO-${1000 + i}`,
        orderSource: isWebsite ? 'WEBSITE' : 'QR',
        orderType: isWebsite ? 'delivery' : 'dine_in',
        customerName: name,
        secureTrackingToken: hash,
        items: [{ menuItemId: item._id, name: item.name, price: item.basePrice, qty: 1, itemTotal: item.basePrice, kitchenStatus: 'served' }],
        subtotal: item.basePrice, total: item.basePrice, paidAmount: item.basePrice,
        paymentStatus: 'paid', orderStatus: 'completed', deliveryStatus: isWebsite ? 'delivered' : 'unassigned',
        stockDeducted: true, createdBy: 'DEMO_SEED'
      });
      await Review.create({
        orderId: order._id, orderNumber: order.orderNumber, orderItemId: order.items[0]._id,
        menuItemId: item._id, itemName: item.name, reviewerName: name, orderSource: order.orderSource, orderType: order.orderType,
        rating, comment, isVerifiedPurchase: true, status: 'published',
        helpfulCount: (i * 3) % 7, history: [{ action: 'PUBLISHED', by: 'SYSTEM' }]
      });
      i += 1;
    }
    console.log('Seeded demo reviews');
  }
};

/** Demo website customer (login: customer@restaurant.com / Customer123!). Change or remove before production. */
export const seedDemoCustomerIfNeeded = async () => {
  const { Customer } = await import('./models/Customer.js');
  if (await Customer.exists({ email: 'customer@restaurant.com' })) return;
  await Customer.create({ name: 'Demo Customer', email: 'customer@restaurant.com', phone: '+92 300 0000000', password: 'Customer123!', address: 'House 12, Street 4', area: '' });
  console.log('Seeded demo customer: customer@restaurant.com');
};
