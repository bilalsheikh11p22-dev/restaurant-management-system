import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ShoppingBag, Menu as MenuIcon, X, Search, User } from 'lucide-react';
import { useCustomer } from '../context/CustomerContext';
import { useCart } from '../context/CartContext';
import { useSettings } from '../context/SettingsContext';

const links = [['/', 'Home'], ['/menu', 'Menu'], ['/about', 'Our Story'], ['/contact', 'Reservations'], ['/my-orders', 'My Orders']];

export const Navbar = () => {
  const { cartItemCount } = useCart();
  const { settings } = useSettings();
  const { customer } = useCustomer();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const overHero = pathname === '/' && !scrolled;

  useEffect(() => { const f = () => setScrolled(window.scrollY > 40); f(); window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f); }, []);
  useEffect(() => { setOpen(false); }, [pathname]);

  const name = settings?.name || 'GourmetHub';

  return (
    <header className={`fixed inset-x-0 top-0 z-40 transition-all duration-300 ${overHero && !open ? 'bg-transparent' : 'bg-ink-950/95 backdrop-blur shadow-soft'}`}>
      <div className="container-x flex h-20 items-center justify-between gap-4">
        <Link to="/" title={name} className="flex min-w-0 max-w-[13rem] shrink flex-col leading-none sm:max-w-[17rem]">
          <span className="brand-text block truncate pb-1 !text-[1.55rem] sm:!text-[1.8rem]">{name}</span>
          <span className="flex items-center gap-2 whitespace-nowrap font-nav text-[8px] sm:text-[9px] uppercase tracking-[0.4em] text-gold-400"><span className="h-px w-5 bg-gold-500/70" />Fine dining · Delivered</span>
        </Link>

        <nav className="hidden shrink-0 items-center gap-6 xl:flex 2xl:gap-9" aria-label="Main">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}>{label}</NavLink>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Link to="/search" aria-label="Search the menu" className="hidden h-10 w-10 items-center justify-center rounded-full text-cream-100 hover:bg-cream-50/10 sm:flex"><Search className="h-5 w-5" /></Link>
          <Link to={customer ? '/my-orders' : '/login'} aria-label={customer ? 'My account' : 'Sign in'} className="flex h-10 items-center gap-2 rounded-full px-3 font-nav text-xs font-semibold uppercase tracking-[0.18em] text-cream-100 hover:bg-cream-50/10"><User className="h-5 w-5" /><span className="hidden whitespace-nowrap sm:inline">{customer ? customer.name.split(' ')[0] : 'Sign in'}</span></Link>
          <Link to="/cart" aria-label={`Cart, ${cartItemCount} items`} className="relative flex h-10 items-center gap-2 rounded-full bg-gold-500 px-4 font-nav text-xs font-bold uppercase tracking-[0.18em] text-ink-950 hover:bg-gold-400">
            <ShoppingBag className="h-4 w-4" /><span className="hidden whitespace-nowrap sm:inline">Order</span>
            {cartItemCount > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-ink-950 px-1 text-[11px] text-gold-400">{cartItemCount}</span>}
          </Link>
          <button className="flex h-10 w-10 items-center justify-center rounded-full text-cream-50 xl:hidden" onClick={() => setOpen(!open)} aria-label="Toggle menu" aria-expanded={open}>
            {open ? <X className="h-6 w-6" /> : <MenuIcon className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="max-h-[calc(100dvh-5rem)] overflow-y-auto border-t border-cream-50/10 bg-ink-950 xl:hidden" aria-label="Mobile">
          <div className="container-x flex flex-col py-3">
            {links.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `border-b border-cream-50/5 py-3.5 font-nav text-sm uppercase tracking-[0.22em] ${isActive ? 'text-gold-400' : 'text-cream-100'}`}>{label}</NavLink>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
};
