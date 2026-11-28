import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, ShieldCheck, Truck, ChefHat, Quote, Star } from 'lucide-react';
import { api, assetUrl, FALLBACK_IMG } from '../lib/apiBase';
import { useSettings } from '../context/SettingsContext';
import { DishCard } from '../components/DishCard';
import { SectionTitle } from '../components/SectionTitle';
import { Stars } from '../components/Stars';
import { timeAgo } from '../lib/format';

const HERO_FALLBACK = 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1800&q=75';

export const HomePage = () => {
  const { settings: s, ratings } = useSettings();
  const [items, setItems] = useState([]);
  const [cats, setCats] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    document.title = `${s?.name || 'GourmetHub'} · Fine Dining & Home Delivery`;
    Promise.all([api('/menu/items'), api('/menu/categories'), api('/public/reviews?limit=6&sort=top')])
      .then(([i, c, r]) => { setItems(i.items || []); setCats(c.categories || []); setReviews(r.reviews || []); })
      .catch(() => {});
  }, [s?.name]);

  const banners = s?.heroBanners?.length ? s.heroBanners : [{ title: 'An evening worth savouring', subtitle: 'Seasonal ingredients, patient cooking, delivered hot to your door.', image: HERO_FALLBACK }];
  useEffect(() => {
    if (banners.length < 2) return undefined;
    const t = setInterval(() => setSlide((x) => (x + 1) % banners.length), 6500);
    return () => clearInterval(t);
  }, [banners.length]);
  const b = banners[slide % banners.length];

  const featured = (items.filter((i) => i.isFeatured).length >= 3 ? items.filter((i) => i.isFeatured) : items).slice(0, 6);
  const open = s?.isOnlineOrderingOpen !== false;

  return (
    <div>
      {/* HERO */}
      <section className="relative flex min-h-[92vh] items-center overflow-hidden bg-ink-950">
        {banners.map((bn, i) => (
          <img key={i} src={assetUrl(bn.image) || HERO_FALLBACK} alt="" aria-hidden="true" onError={(e) => { e.currentTarget.src = HERO_FALLBACK; }}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${i === slide % banners.length ? 'opacity-60' : 'opacity-0'}`} />
        ))}
        <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/70 to-transparent" />
        <div className="container-x relative z-10 pt-24">
          <div className="max-w-2xl fade-up">
            <p className="eyebrow mb-5 !text-gold-400">{b.badge || 'Welcome to ' + (s?.name || 'GourmetHub')}</p>
            <h1 className="font-serif text-5xl font-semibold leading-[1.08] text-cream-50 sm:text-6xl lg:text-7xl">{b.title}</h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-cream-100/80">{b.subtitle}</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link to="/menu" className="btn-gold">Order online <ArrowRight className="h-4 w-4" /></Link>
              <Link to="/contact" className="btn-outline-light">Reserve a table</Link>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-3 text-sm text-cream-100/80">
              <span className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${open ? 'bg-emerald-400' : 'bg-rose-400'}`} />{open ? 'Taking online orders' : 'Online ordering paused'}</span>
              {ratings?.restaurant?.count > 0 && <span className="flex items-center gap-2"><Stars value={ratings.restaurant.average} size="text-base" />{ratings.restaurant.average} · {ratings.restaurant.count} guest reviews</span>}
              <span className="flex items-center gap-2"><Clock className="h-4 w-4 text-gold-400" />{s?.openingHoursText || `${s?.openingTime} - ${s?.closingTime}`}</span>
            </div>
          </div>
        </div>
        {banners.length > 1 && (
          <div className="absolute bottom-8 left-1/2 z-10 flex -translate-x-1/2 gap-2">
            {banners.map((_, i) => <button key={i} aria-label={`Show slide ${i + 1}`} onClick={() => setSlide(i)} className={`h-1.5 rounded-full transition-all ${i === slide % banners.length ? 'w-8 bg-gold-400' : 'w-3 bg-cream-50/40'}`} />)}
          </div>
        )}
      </section>

      {/* PROMISES */}
      <section className="border-b border-ink-900/10 bg-cream-100">
        <div className="container-x grid gap-6 py-10 sm:grid-cols-3">
          {[[ChefHat, 'Crafted fresh', 'Every plate is cooked to order by our kitchen team.'], [Truck, 'Delivered with care', 'Live rider tracking from kitchen to doorstep.'], [ShieldCheck, 'Secure & transparent', 'Honest pricing - taxes and fees shown before you pay.']].map(([Icon, t, d]) => (
            <div key={t} className="flex items-start gap-4"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink-900 text-gold-400"><Icon className="h-5 w-5" /></span><div><p className="font-serif text-lg font-semibold">{t}</p><p className="text-sm text-ink-600">{d}</p></div></div>
          ))}
        </div>
      </section>

      {/* CATEGORIES */}
      {cats.length > 0 && (
        <section className="container-x py-20">
          <SectionTitle eyebrow="The menu" title="Explore by course" subtitle="From first bites to final indulgence, discover what we're serving tonight." />
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {cats.slice(0, 8).map((c) => (
              <Link key={c._id} to={`/category/${c._id}`} className="group relative aspect-[4/5] overflow-hidden rounded-3xl bg-ink-900">
                <img src={assetUrl(c.image) || FALLBACK_IMG} alt="" loading="lazy" onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} className="h-full w-full object-cover opacity-80 transition duration-700 group-hover:scale-110 group-hover:opacity-100" />
                <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/20 to-transparent" />
                <p className="absolute inset-x-0 bottom-5 text-center font-serif text-xl text-cream-50">{c.name}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* FEATURED */}
      {featured.length > 0 && (
        <section className="bg-cream-100 py-20">
          <div className="container-x">
            <SectionTitle eyebrow="Signature dishes" title="Chef's favourites" subtitle="The plates our guests come back for, again and again." />
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{featured.map((i) => <DishCard key={i._id} item={i} />)}</div>
            <div className="mt-12 text-center"><Link to="/menu" className="btn-dark">See the full menu <ArrowRight className="h-4 w-4" /></Link></div>
          </div>
        </section>
      )}

      {/* ABOUT */}
      <section className="container-x grid items-center gap-12 py-20 lg:grid-cols-2">
        <div className="relative">
          <img src="https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=1000&q=70" alt="Inside our restaurant" loading="lazy" className="aspect-[4/5] w-full rounded-[2rem] object-cover shadow-soft" />
          <div className="absolute -bottom-6 -right-2 hidden rounded-2xl bg-ink-900 p-6 text-cream-50 shadow-soft sm:block"><p className="font-serif text-3xl text-gold-400"><span className="inline-flex items-center gap-1.5">{ratings?.restaurant?.average || '4.8'}<Star className="h-6 w-6 fill-current" /></span></p><p className="text-xs uppercase tracking-widest text-cream-100/60">Guest rating</p></div>
        </div>
        <div>
          <p className="eyebrow mb-3">Our story</p>
          <h2 className="font-serif text-4xl font-semibold leading-tight">{s?.aboutTitle || 'A table that tells a story'}</h2>
          <p className="mt-6 text-lg leading-relaxed text-ink-600">{s?.aboutText}</p>
          <Link to="/about" className="btn-outline mt-8">Read more</Link>
        </div>
      </section>

      {/* REVIEWS */}
      {reviews.length > 0 && (
        <section className="bg-ink-900 py-20">
          <div className="container-x">
            <SectionTitle light eyebrow="Kind words" title="What our guests say" />
            <div className="grid gap-5 md:grid-cols-3">
              {reviews.slice(0, 3).map((r) => (
                <figure key={r.id} className="rounded-3xl border border-cream-50/10 bg-ink-800 p-7">
                  <Quote className="mb-4 h-7 w-7 text-gold-500" />
                  <Stars value={r.rating} />
                  <blockquote className="mt-3 text-sm leading-relaxed text-cream-100/85">{r.comment || `Loved the ${r.itemName}.`}</blockquote>
                  <figcaption className="mt-5 text-xs text-cream-100/50"><span className="font-semibold text-cream-50">{r.reviewerName}</span> · on {r.itemName} · {timeAgo(r.createdAt)}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ZONES */}
      {s?.zones?.length > 0 && (
        <section className="container-x py-20">
          <SectionTitle eyebrow="Home delivery" title="We deliver to" subtitle="Estimated times from the moment your order is confirmed." />
          <div className="mx-auto grid max-w-4xl gap-3 sm:grid-cols-2">
            {s.zones.filter((z) => z.isActive !== false).map((z) => (
              <div key={z.name} className="flex items-center justify-between rounded-2xl bg-white px-6 py-4 ring-1 ring-ink-900/5">
                <span className="font-medium">{z.name}</span><span className="text-sm text-ink-600">~{z.estimatedMinutes} min · Rs. {z.fee}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
