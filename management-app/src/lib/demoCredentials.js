// Auto-fill ("auto password") options for the login page. These are the demo accounts created by the backend seed.
// For a real deployment set VITE_AUTOFILL_LOGIN=false (hides the buttons) and change the seeded passwords.
export const AUTOFILL_ENABLED = import.meta.env.VITE_AUTOFILL_LOGIN !== 'false';

export const AUTOFILL_ACCOUNTS = [
  { role: 'owner', label: 'Owner', icon: 'crown', email: 'owner@restaurant.com', password: 'Owner123!' },
  { role: 'manager', label: 'Manager', icon: 'clipboard', email: 'manager@restaurant.com', password: 'Manager123!' },
  { role: 'cashier', label: 'Cashier', icon: 'card', email: 'cashier@restaurant.com', password: 'Cashier123!' },
  { role: 'kitchen', label: 'KDS / Kitchen', icon: 'chef', email: 'chef@restaurant.com', password: 'Kitchen123!' },
  { role: 'waiter', label: 'Waiter', icon: 'concierge', email: 'waiter@restaurant.com', password: 'Waiter123!' },
  { role: 'rider', label: 'Rider', icon: 'bike', email: 'rider@restaurant.com', password: 'Rider123!' }
];
