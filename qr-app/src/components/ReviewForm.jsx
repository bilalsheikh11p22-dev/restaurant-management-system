import React, { useState } from 'react';
import { Camera } from 'lucide-react';
import { api } from '../lib/apiBase';
import { StarInput } from './Stars';

const MAX = 3;
const readFile = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });

/** Downscale phone photos in the browser so uploads stay small (the server still validates type + size). */
const shrink = async (file) => {
  const src = await readFile(file);
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = img.width * scale; c.height = img.height * scale;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
};

export const ReviewForm = ({ item, context, existing, onDone }) => {
  const [rating, setRating] = useState(existing?.rating || 0);
  const [comment, setComment] = useState(existing?.comment || '');
  const [images, setImages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const addPhotos = async (e) => {
    const files = [...e.target.files].slice(0, MAX - images.length);
    try {
      const out = [];
      for (const f of files) { if (!/^image\/(jpeg|png|webp)$/.test(f.type)) throw new Error('Only JPG, PNG or WEBP photos are allowed'); out.push(await shrink(f)); }
      setImages((p) => [...p, ...out].slice(0, MAX));
    } catch (err) { setError(err.message); }
    e.target.value = '';
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!rating) { setError('Please choose a star rating'); return; }
    setBusy(true); setError('');
    try {
      const editKey = `rms_review_${existing?.id}`;
      const res = existing
        ? await api(`/public/reviews/${existing.id}`, { method: 'PUT', body: { editToken: localStorage.getItem(editKey), rating, comment, ...(images.length ? { images: [...(existing.images || []), ...images] } : {}) } })
        : await api('/public/reviews', { method: 'POST', body: { ...context, orderItemId: item.orderItemId, rating, comment, images } });
      if (res.editToken) localStorage.setItem(`rms_review_${res.review.id}`, res.editToken);
      onDone(res);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl bg-cream-100 p-5">
      <p className="font-serif text-lg">{existing ? 'Edit your review of' : 'How was'} {item.name}?</p>
      <StarInput value={rating} onChange={setRating} label="Your rating" />
      <textarea className="field h-24" maxLength={1000} placeholder="Tell others what you loved (optional)" value={comment} onChange={(e) => setComment(e.target.value)} />
      <div>
        <label className="btn-outline cursor-pointer !px-4 !py-2 text-xs">
          <Camera className="mr-1.5 inline h-4 w-4 -mt-0.5" /> Add photos ({images.length}/{MAX})
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={addPhotos} disabled={images.length >= MAX} />
        </label>
        {images.length > 0 && <div className="mt-3 flex gap-2">{images.map((src, i) => <div key={i} className="relative"><img src={src} alt="" className="h-16 w-16 rounded-lg object-cover" /><button type="button" aria-label="Remove photo" onClick={() => setImages(images.filter((_, k) => k !== i))} className="absolute -right-1.5 -top-1.5 h-5 w-5 rounded-full bg-ink-900 text-xs text-white">×</button></div>)}</div>}
      </div>
      {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
      <button className="btn-dark" disabled={busy}>{busy ? 'Submitting…' : existing ? 'Save changes' : 'Post review'}</button>
    </form>
  );
};
