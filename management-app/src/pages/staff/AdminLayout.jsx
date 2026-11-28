import React, { useState, useEffect, useRef } from 'react';
import { WEBSITE_URL } from '../../lib/apiBase';
import { Link, useNavigate, useLocation, Outlet, Navigate } from 'react-router-dom';
import {
  LayoutDashboard,
  UtensilsCrossed,
  Receipt,
  ChefHat,
  ConciergeBell,
  Bike,
  Package,
  Layers,
  LogOut,
  Bell,
  Volume2,
  VolumeX,
  ChevronDown,
  ExternalLink,
  ShieldAlert,
  Star,
  Truck,
  Users,
  Settings as SettingsIcon,
  BarChart3,
  Wallet,
  CalendarDays,
  QrCode as QrIcon,
  BookOpen,
  Menu as MenuIcon,
  X as CloseIcon,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';

const NOTIF_ICONS = { order: Receipt, kitchen: ChefHat, service: ConciergeBell, delivery: Bike, warning: ShieldAlert, inventory: Package, review: Star };

export const AdminLayout = () => {
  const { user, logout, switchRole } = useAuth();
  const { notifications, removeNotification, clearNotifications, audioEnabled, setAudioEnabled } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();

  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showRoleMenu, setShowRoleMenu] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);            // phone / tablet drawer
  const [collapsed, setCollapsed] = useState(() => {               // desktop: sidebar hidden or shown (remembered)
    try { return localStorage.getItem('admin.sidebarCollapsed') === '1'; } catch { return false; }
  });
  const mainRef = useRef(null);

  useEffect(() => { try { localStorage.setItem('admin.sidebarCollapsed', collapsed ? '1' : '0'); } catch { /* ignore */ } }, [collapsed]);
  // close the drawer / menus whenever the page changes, and start the new page at the top
  useEffect(() => { setMobileOpen(false); setShowNotifMenu(false); mainRef.current?.scrollTo({ top: 0 }); }, [location.pathname]);
  // Esc closes the drawer; lock page scroll while it is open on phones
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { setMobileOpen(false); setShowNotifMenu(false); setShowRoleMenu(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { document.body.style.overflow = mobileOpen ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [mobileOpen]);
  // scroll-reveal for cards inside the active panel
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return undefined;
    const root = mainRef.current; if (!root) return undefined;
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting && en.boundingClientRect.top > en.rootBounds.bottom) return;
      io.unobserve(en.target); en.target.classList.add('is-visible');
      setTimeout(() => { en.target.classList.remove('reveal', 'is-visible'); en.target.style.removeProperty('--reveal-delay'); }, 900);
    }), { root, threshold: 0.05 });
    let raf = 0;
    const tag = () => { raf = 0; root.querySelectorAll('section:not([data-rv])').forEach((el, i) => {
      // only things below the first screen animate on scroll; the first ones use the page-enter animation
      if (el.getBoundingClientRect().top < root.getBoundingClientRect().bottom - 40) { el.dataset.rv = '1'; return; }
      el.dataset.rv = '1'; el.style.setProperty('--reveal-delay', `${(i % 3) * 80}ms`); el.classList.add('reveal'); io.observe(el);
    }); };
    const mo = new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(tag); });
    mo.observe(root, { childList: true, subtree: true });
    raf = requestAnimationFrame(tag);
    return () => { mo.disconnect(); io.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, [location.pathname]);

  if (!user) return <Navigate to="/login" replace />;
  const DEMO_ENABLED = import.meta.env.DEV && import.meta.env.VITE_DEMO_LOGIN === 'true';

  // Sidebar navigation links based on user role
  const navItems = [
    { label: 'Owner Portal', path: '/admin/owner', icon: LayoutDashboard, roles: ['owner'] },
    { label: 'Manager Operations', path: '/admin/manager', icon: Layers, roles: ['owner', 'manager'] },
    { label: 'Cashier / POS', path: '/admin/pos', icon: Receipt, roles: ['owner', 'manager', 'cashier'] },
    { label: 'Kitchen (KDS)', path: '/admin/kds', icon: ChefHat, roles: ['owner', 'manager', 'kitchen'] },
    { label: 'Waiter Dashboard', path: '/admin/waiter', icon: ConciergeBell, roles: ['owner', 'manager', 'waiter'] },
    { label: 'Delivery Boy Panel', path: '/admin/rider', icon: Bike, roles: ['rider'] },
    { label: 'Inventory & Recipes', path: '/admin/inventory', icon: Package, roles: ['owner', 'manager', 'kitchen'] },
    { label: 'Tables & QR Codes', path: '/admin/tables', icon: QrIcon, roles: ['owner', 'manager', 'cashier', 'waiter'] },
    { label: 'Delivery Control', path: '/admin/delivery', icon: Truck, roles: ['owner', 'manager'] },
    { label: 'Menu Management', path: '/admin/menu', icon: BookOpen, roles: ['owner', 'manager'] },
    { label: 'Suppliers & Purchasing', path: '/admin/purchasing', icon: Truck, roles: ['owner', 'manager'] },
    { label: 'Payments & COD', path: '/admin/finance', icon: Wallet, roles: ['owner', 'manager', 'cashier'] },
    { label: 'Reviews & Ratings', path: '/admin/reviews', icon: Star, roles: ['owner', 'manager'] },
    { label: 'Reservations & Expenses', path: '/admin/operations', icon: CalendarDays, roles: ['owner', 'manager'] },
    { label: 'Reports & Audit', path: '/admin/reports', icon: BarChart3, roles: ['owner', 'manager'] },
    { label: 'Staff & Shifts', path: '/admin/staff', icon: Users, roles: ['owner', 'manager'] },
    { label: 'Restaurant Settings', path: '/admin/settings', icon: SettingsIcon, roles: ['owner'] },
  ];

  const allowedNav = navItems.filter(item => item.roles.includes(user.role));
  const current = allowedNav.find(i => location.pathname.startsWith(i.path));

  const handleRoleSwitch = async (role) => {
    setShowRoleMenu(false);
    await switchRole(role);
    switch (role) {
      case 'owner': navigate('/admin/owner'); break;
      case 'manager': navigate('/admin/manager'); break;
      case 'cashier': navigate('/admin/pos'); break;
      case 'kitchen': navigate('/admin/kds'); break;
      case 'waiter': navigate('/admin/waiter'); break;
      case 'rider': navigate('/admin/rider'); break;
      default: navigate('/admin/pos');
    }
  };

  return (
    <div className="h-[100dvh] overflow-hidden bg-slate-900 text-slate-100 flex font-sans">
      {/* Dark overlay behind the drawer on phones / tablets */}
      <div onClick={() => setMobileOpen(false)} aria-hidden="true"
        className={`fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm transition-opacity duration-300 lg:hidden ${mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0'}`} />

      {/* Sidebar: slide-in drawer on phones, collapsible column on desktop */}
      <aside aria-label="Main navigation"
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-slate-950 border-r border-gold-500/15 overflow-hidden transition-all duration-300 ease-out
          ${mobileOpen ? 'translate-x-0 shadow-soft' : '-translate-x-full'}
          lg:static lg:z-auto lg:max-w-none lg:translate-x-0 lg:shrink-0 lg:shadow-none ${collapsed ? 'lg:w-0 lg:border-r-0' : 'lg:w-64'}`}>
        <div className="flex h-full w-72 max-w-[85vw] flex-col lg:w-64 lg:max-w-none">
        {/* Brand */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800 shrink-0">
          <Link to="/admin" className="flex flex-col leading-none">
            <span className="brand-text text-[1.7rem]">GourmetHub</span>
            <span className="mt-1 flex items-center gap-2 font-nav text-[8px] uppercase tracking-[0.35em] text-gold-400"><span className="h-px w-4 bg-gold-500/70" />Staff portal</span>
          </Link>
          <div className="flex items-center gap-1">
            {WEBSITE_URL && (
              <a href={WEBSITE_URL} target="_blank" rel="noreferrer" title="View Customer Website" className="p-1.5 text-slate-500 hover:text-gold-400">
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
            <button onClick={() => setMobileOpen(false)} aria-label="Close menu" className="p-1.5 text-slate-400 hover:text-gold-400 lg:hidden"><CloseIcon className="w-5 h-5" /></button>
          </div>
        </div>

        {/* User Card */}
        <div className="p-4 border-b border-slate-800/80 bg-slate-900/40">
          <div className="flex items-center justify-between">
            <div className="overflow-hidden">
              <p className="text-xs font-bold text-white truncate">{user.name}</p>
              <span className="inline-block px-2 py-0.5 mt-1 rounded text-[10px] font-bold uppercase tracking-wider bg-brand-500/20 text-brand-400">
                {user.role}
              </span>
            </div>

            {/* Quick Role Switcher Pill (dev only) */}
            {DEMO_ENABLED && <div className="relative">
              <button
                onClick={() => setShowRoleMenu(!showRoleMenu)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
                title="Switch Role"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {showRoleMenu && (
                <div className="absolute left-0 mt-2 w-44 rounded-xl bg-slate-800 border border-slate-700 shadow-2xl py-1 z-50 text-xs">
                  <span className="px-3 py-1.5 text-[10px] uppercase font-bold text-slate-400 block border-b border-slate-700">
                    Switch Active Role
                  </span>
                  {['owner', 'manager', 'cashier', 'kitchen', 'waiter', 'rider'].map(r => (
                    <button
                      key={r}
                      onClick={() => handleRoleSwitch(r)}
                      className={`w-full text-left px-3 py-1.5 capitalize hover:bg-slate-700 transition-colors ${
                        user.role === r ? 'text-brand-400 font-bold' : 'text-slate-300'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              )}
            </div>}
          </div>
        </div>

        {/* Navigation */}
        <nav className="p-3 space-y-1 flex-1 overflow-y-auto">
          {allowedNav.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname.startsWith(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`group flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-nav text-[11px] font-semibold uppercase tracking-[0.12em] transition-all ${
                  isActive
                    ? 'bg-brand-600 text-slate-950 shadow-md shadow-gold-500/20'
                    : 'text-slate-400 hover:text-gold-300 hover:bg-slate-850 hover:translate-x-0.5'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Footer logout */}
        <div className="p-3 border-t border-slate-800 shrink-0">
          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/10 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <header className="h-16 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-2 shrink-0">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button onClick={() => setMobileOpen(true)} aria-label="Open menu" className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors lg:hidden"><MenuIcon className="w-5 h-5" /></button>
            <button onClick={() => setCollapsed(c => !c)} aria-label={collapsed ? 'Show sidebar' : 'Hide sidebar'} title={collapsed ? 'Show sidebar' : 'Hide sidebar'} className="hidden lg:flex p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-gold-400 transition-colors">
              {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
            <div className="min-w-0">
              <p className="truncate font-serif text-base sm:text-lg font-semibold text-cream-50 leading-tight">{current?.label || 'Dashboard'}</p>
              <p className="hidden sm:block text-[10px] font-nav font-semibold text-slate-400 uppercase tracking-[0.25em]">Branch · <span className="text-gold-400">Main Branch</span></p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {/* Audio Toggle */}
            <button
              onClick={() => setAudioEnabled(!audioEnabled)}
              className={`p-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                audioEnabled
                  ? 'border-emerald-500/40 text-emerald-400 bg-emerald-500/10'
                  : 'border-slate-700 text-slate-500 bg-slate-800'
              }`}
              title={audioEnabled ? 'Sound Alerts On' : 'Sound Alerts Muted'}
            >
              {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span className="hidden sm:inline">{audioEnabled ? 'Sound On' : 'Muted'}</span>
            </button>

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setShowNotifMenu(!showNotifMenu)}
                className="relative p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center animate-pulse">
                    {notifications.length}
                  </span>
                )}
              </button>

              {/* Notification Drawer */}
              {showNotifMenu && (
                <div className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl bg-slate-800 border border-slate-700 shadow-2xl py-3 z-50 text-xs animate-in fade-in zoom-in-95">
                  <div className="px-4 pb-2 border-b border-slate-700 flex items-center justify-between">
                    <span className="font-bold text-white">Live Event Alerts</span>
                    {notifications.length > 0 && (
                      <button
                        onClick={clearNotifications}
                        className="text-[10px] text-slate-400 hover:text-white"
                      >
                        Clear All
                      </button>
                    )}
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-700/60">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-slate-400 text-xs">
                        No new notifications
                      </div>
                    ) : (
                      notifications.map(n => (
                        <div key={n.id} className="p-3 hover:bg-slate-750 transition-colors flex items-start justify-between gap-2">
                          <div>
                            <p className="flex items-center gap-1.5 font-bold text-slate-200">{(() => { const I = NOTIF_ICONS[n.type] || Bell; return <I className="h-3.5 w-3.5 shrink-0 text-gold-400" />; })()}{n.title}</p>
                            <p className="text-[11px] text-slate-400 mt-0.5">{n.message}</p>
                          </div>
                          <button
                            onClick={() => removeNotification(n.id)}
                            className="text-slate-500 hover:text-slate-300"
                          >
                            ×
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Dynamic Nested Route Content */}
        <main ref={mainRef} className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-6 bg-slate-900 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div key={location.pathname} className="page-enter min-w-0">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
