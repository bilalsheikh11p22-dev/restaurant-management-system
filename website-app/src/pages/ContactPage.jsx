import React, { useEffect, useState } from 'react';
import { MapPin, Phone, Mail, Clock, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/apiBase';
import { useSettings } from '../context/SettingsContext';

export const ContactPage = () => {
  const { settings: s } = useSettings();
  const [f, setF] = useState({ guestName: '', phone: '', dateTime: '', partySize: 2, notes: '' });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { document.title = 'Reservations & contact'; }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await api('/public/reservations', { method: 'POST', body: { ...f, dateTime: new Date(f.dateTime).toISOString() } }); setDone(true); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const min = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  return (
    <div className="container-x pb-24 pt-32">
      <div className="mb-12 text-center"><p className="eyebrow mb-3">Visit us</p><h1 className="font-serif text-4xl sm:text-5xl">Reserve a table</h1><p className="mx-auto mt-3 max-w-xl text-ink-600">Request a table and our team will confirm by phone shortly.</p></div>
      <div className="grid gap-10 lg:grid-cols-2">
        <form onSubmit={submit} className="space-y-4 rounded-3xl bg-white p-8 shadow-soft ring-1 ring-ink-900/5">
          {done ? (
            <div className="py-10 text-center"><CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-gold-500" /><p className="font-serif text-3xl">Request received</p><p className="mt-3 text-ink-600">We'll call {f.phone} to confirm your booking.</p></div>
          ) : (<>
            <label className="block text-sm font-medium">Your name<input required className="field mt-1.5" value={f.guestName} onChange={set('guestName')} autoComplete="name" /></label>
            <label className="block text-sm font-medium">Phone<input required type="tel" className="field mt-1.5" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium">Date & time<input required type="datetime-local" min={min} className="field mt-1.5" value={f.dateTime} onChange={set('dateTime')} /></label>
              <label className="block text-sm font-medium">Guests<input required type="number" min="1" max="20" className="field mt-1.5" value={f.partySize} onChange={set('partySize')} /></label>
            </div>
            <label className="block text-sm font-medium">Special requests<textarea className="field mt-1.5 h-24" maxLength={300} value={f.notes} onChange={set('notes')} placeholder="Birthday, high chair, window seat…" /></label>
            {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
            <button className="btn-gold w-full !py-4" disabled={busy}>{busy ? 'Sending…' : 'Request reservation'}</button>
          </>)}
        </form>
        <div className="space-y-6">
          <div className="space-y-5 rounded-3xl bg-ink-900 p-8 text-cream-100">
            {s?.address && <p className="flex gap-4"><MapPin className="h-5 w-5 shrink-0 text-gold-400" />{s.address}</p>}
            {s?.phone && <p className="flex gap-4"><Phone className="h-5 w-5 shrink-0 text-gold-400" /><a href={`tel:${s.phone}`}>{s.phone}</a></p>}
            {s?.email && <p className="flex gap-4"><Mail className="h-5 w-5 shrink-0 text-gold-400" /><a href={`mailto:${s.email}`}>{s.email}</a></p>}
            <p className="flex gap-4"><Clock className="h-5 w-5 shrink-0 text-gold-400" />{s?.openingHoursText}</p>
          </div>
          {s?.mapEmbedUrl && <iframe title="Map" src={s.mapEmbedUrl} loading="lazy" className="h-72 w-full rounded-3xl border-0" referrerPolicy="no-referrer-when-downgrade" />}
        </div>
      </div>
    </div>
  );
};
