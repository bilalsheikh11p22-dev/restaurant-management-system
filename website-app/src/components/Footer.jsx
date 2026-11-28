import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Phone, Mail, Clock, Instagram, Facebook, MessageCircle } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';

export const Footer = () => {
  const { settings: s } = useSettings();
  return (
    <footer className="bg-ink-950 text-cream-100/80">
      <div className="container-x grid gap-10 py-16 md:grid-cols-4">
        <div className="md:col-span-1">
          <p className="font-serif text-2xl text-cream-50">{s?.name || 'GourmetHub'}</p>
          <p className="mt-3 text-sm leading-relaxed text-cream-100/60">{s?.tagline || 'Crafted with care, delivered with pride.'}</p>
          <div className="mt-5 flex gap-3">
            {s?.socials?.instagram && <a aria-label="Instagram" href={s.socials.instagram} target="_blank" rel="noreferrer" className="rounded-full border border-cream-50/20 p-2 hover:border-gold-400 hover:text-gold-400"><Instagram className="h-4 w-4" /></a>}
            {s?.socials?.facebook && <a aria-label="Facebook" href={s.socials.facebook} target="_blank" rel="noreferrer" className="rounded-full border border-cream-50/20 p-2 hover:border-gold-400 hover:text-gold-400"><Facebook className="h-4 w-4" /></a>}
            {s?.socials?.whatsapp && <a aria-label="WhatsApp" href={s.socials.whatsapp} target="_blank" rel="noreferrer" className="rounded-full border border-cream-50/20 p-2 hover:border-gold-400 hover:text-gold-400"><MessageCircle className="h-4 w-4" /></a>}
          </div>
        </div>
        <div>
          <h3 className="mb-4 font-serif text-lg text-cream-50">Explore</h3>
          <ul className="space-y-2.5 text-sm">
            {[['/menu', 'Our menu'], ['/cart', 'Your order'], ['/my-orders', 'Track an order'], ['/about', 'Our story'], ['/contact', 'Reserve a table']].map(([to, l]) => <li key={to}><Link to={to} className="hover:text-gold-400">{l}</Link></li>)}
          </ul>
        </div>
        <div>
          <h3 className="mb-4 font-serif text-lg text-cream-50">Visit us</h3>
          <ul className="space-y-3 text-sm">
            {s?.address && <li className="flex gap-2.5"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold-500" />{s.address}</li>}
            {s?.phone && <li className="flex gap-2.5"><Phone className="mt-0.5 h-4 w-4 shrink-0 text-gold-500" /><a href={`tel:${s.phone}`} className="hover:text-gold-400">{s.phone}</a></li>}
            {s?.email && <li className="flex gap-2.5"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-gold-500" /><a href={`mailto:${s.email}`} className="hover:text-gold-400">{s.email}</a></li>}
          </ul>
        </div>
        <div>
          <h3 className="mb-4 font-serif text-lg text-cream-50">Opening hours</h3>
          <p className="flex gap-2.5 text-sm"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-gold-500" />{s?.openingHoursText || `${s?.openingTime || '11:00'} - ${s?.closingTime || '23:30'}`}</p>
          <p className="mt-3 text-xs text-cream-100/50">Online orders accepted {s?.openingTime} - {s?.closingTime}.</p>
        </div>
      </div>
      <div className="border-t border-cream-50/10 py-5 text-center text-xs text-cream-100/45">© {new Date().getFullYear()} {s?.name || 'GourmetHub'}. All rights reserved.</div>
    </footer>
  );
};
