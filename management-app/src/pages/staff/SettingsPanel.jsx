import React, { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/apiBase';
import { Card, Btn, PageHeader, Field, inputCls } from '../../components/ui';

const Toggle = ({ label, value, onChange, hint }) => (
  <label className="flex items-start justify-between gap-4 py-2 text-xs cursor-pointer">
    <span><span className="text-slate-200 font-bold block">{label}</span>{hint && <span className="text-slate-500">{hint}</span>}</span>
    <input type="checkbox" className="mt-1 w-4 h-4 accent-orange-500" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
  </label>
);

export const SettingsPanel = () => {
  const [s, setS] = useState(null);
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { apiFetch('/settings').then((d) => setS(d.settings)).catch((e) => setError(e.message)); }, []);
  if (!s) return <p className="text-xs text-slate-400">{error || 'Loading settings…'}</p>;

  const set = (k) => (e) => setS({ ...s, [k]: e.target.type === 'number' ? Number(e.target.value) : e.target.value });
  const flag = (k) => (v) => setS({ ...s, [k]: v });
  const setZone = (i, k, v) => setS({ ...s, zones: s.zones.map((z, idx) => (idx === i ? { ...z, [k]: v } : z)) });
  const setBanner = (i, k, v) => setS({ ...s, heroBanners: s.heroBanners.map((b, idx) => (idx === i ? { ...b, [k]: v } : b)) });

  const save = async () => {
    try {
      const { _id, ...body } = s;
      const d = await apiFetch('/settings', { method: 'PATCH', body });
      setS(d.settings); setSaved('Settings saved'); setError('');
      setTimeout(() => setSaved(''), 2500);
    } catch (e) { setError(e.message); }
  };

  return (
    <div className="max-w-5xl">
      <PageHeader title="Restaurant Settings" subtitle="Controls what customers see on the websites and how the system behaves">
        {saved && <span className="text-xs text-emerald-400 font-bold">{saved}</span>}
        <Btn onClick={save}>Save changes</Btn>
      </PageHeader>
      {error && <p className="text-rose-400 text-xs mb-3">{error}</p>}

      <div className="grid lg:grid-cols-2 gap-4">
        <Card title="Restaurant profile">
          <div className="space-y-3">
            {[['name', 'Name'], ['tagline', 'Tagline'], ['address', 'Address'], ['phone', 'Phone'], ['email', 'Email']].map(([k, l]) => <Field key={k} label={l}><input className={inputCls} value={s[k] || ''} onChange={set(k)} /></Field>)}
          </div>
        </Card>

        <Card title="Business hours & online ordering">
          <div className="grid grid-cols-2 gap-3 mb-2">
            <Field label="Opens"><input type="time" className={inputCls} value={s.openingTime} onChange={set('openingTime')} /></Field>
            <Field label="Closes (can be after midnight)"><input type="time" className={inputCls} value={s.closingTime} onChange={set('closingTime')} /></Field>
          </div>
          <Field label="Hours text shown on the website"><input className={inputCls} value={s.openingHoursText || ''} onChange={set('openingHoursText')} /></Field>
          <Field label="Timezone"><input className={inputCls} value={s.timezone || ''} onChange={set('timezone')} /></Field>
          <Toggle label="Accept online delivery orders" value={s.isOnlineOrderingOpen} onChange={flag('isOnlineOrderingOpen')} hint="Switch off to pause the website instantly" />
          <Toggle label="Online card / wallet payment" value={s.onlinePaymentEnabled} onChange={flag('onlinePaymentEnabled')} hint="Currently a simulated gateway until a provider is connected" />
        </Card>

        <Card title="Tax, charges & minimums">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tax %"><input type="number" className={inputCls} value={s.taxPercent} onChange={set('taxPercent')} /></Field>
            <Field label="Dine-in service charge %"><input type="number" className={inputCls} value={s.serviceChargePercent} onChange={set('serviceChargePercent')} /></Field>
            <Field label="Default delivery fee"><input type="number" className={inputCls} value={s.defaultDeliveryFee} onChange={set('defaultDeliveryFee')} /></Field>
            <Field label="Minimum delivery order"><input type="number" className={inputCls} value={s.minOrderAmount} onChange={set('minOrderAmount')} /></Field>
            <Field label="Cashier max discount %"><input type="number" className={inputCls} value={s.maxCashierDiscountPercent} onChange={set('maxCashierDiscountPercent')} /></Field>
            <Field label="Cashier refund limit (Rs.)"><input type="number" className={inputCls} value={s.refundApprovalLimit} onChange={set('refundApprovalLimit')} /></Field>
          </div>
        </Card>

        <Card title="Delivery assignment rules">
          <Toggle label="Automatic rider assignment" value={s.autoDeliveryAssignment} onChange={flag('autoDeliveryAssignment')} />
          <Toggle label="Require delivery OTP" value={s.deliveryOtpRequired} onChange={flag('deliveryOtpRequired')} hint="Customer shows a 4-digit code to the rider" />
          <div className="grid grid-cols-3 gap-3 mt-2">
            <Field label="Max jobs / rider"><input type="number" className={inputCls} value={s.maxRiderActiveJobs} onChange={set('maxRiderActiveJobs')} /></Field>
            <Field label="Offer timeout (s)"><input type="number" className={inputCls} value={s.deliveryAssignmentTimeoutSeconds} onChange={set('deliveryAssignmentTimeoutSeconds')} /></Field>
            <Field label="Max retries"><input type="number" className={inputCls} value={s.maxAssignmentAttempts} onChange={set('maxAssignmentAttempts')} /></Field>
          </div>
        </Card>

        <Card title="Inventory, purchasing & reviews">
          <Toggle label="Block orders when ingredients run short" value={s.blockOrdersOnStockShortage} onChange={flag('blockOrdersOnStockShortage')} hint="Off = allow, record the shortage and alert managers" />
          <Toggle label="Purchase orders need approval" value={s.purchaseApprovalRequired} onChange={flag('purchaseApprovalRequired')} />
          <Toggle label="Customers can edit their reviews" value={s.allowReviewEdit} onChange={flag('allowReviewEdit')} />
          <Toggle label="Customers can delete their reviews" value={s.allowReviewDelete} onChange={flag('allowReviewDelete')} />
          <Toggle label="Helpful / Not helpful votes" value={s.helpfulVotesEnabled} onChange={flag('helpfulVotesEnabled')} />
        </Card>

        <Card title="Website content">
          <Field label="About title"><input className={inputCls} value={s.aboutTitle || ''} onChange={set('aboutTitle')} /></Field>
          <div className="mt-3"><Field label="About text"><textarea className={`${inputCls} h-24`} value={s.aboutText || ''} onChange={set('aboutText')} /></Field></div>
          <div className="mt-3"><Field label="Google Maps embed URL"><input className={inputCls} value={s.mapEmbedUrl || ''} onChange={set('mapEmbedUrl')} /></Field></div>
          <div className="grid grid-cols-3 gap-2 mt-3">
            {['instagram', 'facebook', 'whatsapp'].map((k) => <Field key={k} label={k}><input className={inputCls} value={s.socials?.[k] || ''} onChange={(e) => setS({ ...s, socials: { ...s.socials, [k]: e.target.value } })} /></Field>)}
          </div>
        </Card>

        <Card title="Delivery zones & fees" className="lg:col-span-2">
          <div className="space-y-2">
            {s.zones.map((z, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-center">
                <input className={`${inputCls} col-span-4`} value={z.name} onChange={(e) => setZone(i, 'name', e.target.value)} placeholder="Zone name" />
                <input type="number" className={`${inputCls} col-span-2`} value={z.fee} onChange={(e) => setZone(i, 'fee', Number(e.target.value))} placeholder="Fee" />
                <input type="number" className={`${inputCls} col-span-2`} value={z.estimatedMinutes} onChange={(e) => setZone(i, 'estimatedMinutes', Number(e.target.value))} placeholder="Minutes" />
                <input type="number" className={`${inputCls} col-span-2`} value={z.minOrderAmount ?? ''} onChange={(e) => setZone(i, 'minOrderAmount', e.target.value === '' ? undefined : Number(e.target.value))} placeholder="Min order" />
                <label className="col-span-1 text-[11px] text-slate-300 flex items-center gap-1"><input type="checkbox" checked={z.isActive !== false} onChange={(e) => setZone(i, 'isActive', e.target.checked)} />on</label>
                <button className="col-span-1 text-rose-400 text-lg" onClick={() => setS({ ...s, zones: s.zones.filter((_, idx) => idx !== i) })}>×</button>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-slate-500 mt-2">Columns: name · delivery fee · estimated minutes · minimum order for this zone</p>
          <Btn variant="ghost" className="mt-3" onClick={() => setS({ ...s, zones: [...s.zones, { name: '', fee: s.defaultDeliveryFee, estimatedMinutes: 40, isActive: true }] })}>+ Add zone</Btn>
        </Card>

        <Card title="Homepage hero banners" className="lg:col-span-2">
          {s.heroBanners.map((b, i) => (
            <div key={i} className="grid md:grid-cols-4 gap-2 mb-2">
              <input className={inputCls} placeholder="Title" value={b.title || ''} onChange={(e) => setBanner(i, 'title', e.target.value)} />
              <input className={inputCls} placeholder="Subtitle" value={b.subtitle || ''} onChange={(e) => setBanner(i, 'subtitle', e.target.value)} />
              <input className={inputCls} placeholder="Image URL" value={b.image || ''} onChange={(e) => setBanner(i, 'image', e.target.value)} />
              <div className="flex gap-2"><input className={inputCls} placeholder="Badge" value={b.badge || ''} onChange={(e) => setBanner(i, 'badge', e.target.value)} /><button className="text-rose-400 text-lg" onClick={() => setS({ ...s, heroBanners: s.heroBanners.filter((_, idx) => idx !== i) })}>×</button></div>
            </div>
          ))}
          <Btn variant="ghost" onClick={() => setS({ ...s, heroBanners: [...s.heroBanners, { title: '', subtitle: '', image: '', badge: '' }] })}>+ Add banner</Btn>
        </Card>
      </div>
    </div>
  );
};
