import React from 'react';
import { Check } from 'lucide-react';
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { CartProvider, useCart } from './context/CartContext';
import { SettingsProvider, useSettings } from './context/SettingsContext';
import { CustomerProvider } from './context/CustomerContext';
import { LoginPage } from './pages/LoginPage';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { ScrollEffects } from './components/ScrollEffects';
import { HomePage } from './pages/HomePage';
import { MenuPage } from './pages/MenuPage';
import { DishPage } from './pages/DishPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { ConfirmationPage } from './pages/ConfirmationPage';
import { TrackPage } from './pages/TrackPage';
import { MyOrdersPage } from './pages/MyOrdersPage';
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';
import { SearchPage } from './pages/SearchPage';
import { CategoryPage } from './pages/CategoryPage';
import { PaymentResultPage } from './pages/PaymentResultPage';

const ScrollTop = () => { const { pathname } = useLocation(); useEffect(() => { window.scrollTo(0, 0); }, [pathname]); return null; };

const Toast = () => { const { toast } = useCart(); return toast ? <div role="status" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink-900 px-6 py-3 text-sm font-medium text-cream-50 shadow-soft fade-up"><Check className="mr-2 inline h-4 w-4 -mt-0.5 text-gold-400" />{toast}</div> : null; };

const PausedBanner = () => {
  const { settings } = useSettings();
  if (!settings || settings.isOnlineOrderingOpen !== false) return null;
  return <div className="fixed inset-x-0 top-20 z-30 bg-wine-600 py-2 text-center text-xs font-medium text-white">Online ordering is temporarily paused. You can still browse our menu.</div>;
};

const NotFound = () => <div className="container-x py-40 text-center"><p className="font-serif text-5xl">404</p><p className="mt-3 text-ink-600">That page isn't on our menu.</p><Link to="/" className="btn-dark mt-6">Back home</Link></div>;

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <SettingsProvider>
       <CustomerProvider>
        <CartProvider>
          <ScrollTop />
          <ScrollEffects />
          <Navbar />
          <PausedBanner />
          <main id="main" className="min-h-screen">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/menu" element={<MenuPage />} />
              <Route path="/menu/:id" element={<DishPage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/category" element={<CategoryPage />} />
              <Route path="/category/:id" element={<CategoryPage />} />
              <Route path="/payment-result/:token" element={<PaymentResultPage />} />
              <Route path="/cart" element={<CartPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/order-confirmation/:token" element={<ConfirmationPage />} />
              <Route path="/track/:token" element={<TrackPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/my-orders" element={<MyOrdersPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </main>
          <Footer />
          <Toast />
        </CartProvider>
       </CustomerProvider>
      </SettingsProvider>
    </BrowserRouter>
  );
}
