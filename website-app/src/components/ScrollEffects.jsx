import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowUp } from 'lucide-react';

/**
 * Scroll animations for the whole website (no per-page code needed):
 *  - sections, headings, grid cards and footer columns fade/slide in as they enter the screen
 *  - gold reading-progress bar at the top
 *  - back-to-top button
 * Respects "reduce motion" system setting.
 */
const SELECTOR = [
  'main h1', 'main h2', 'main .eyebrow',
  'main [class*="grid-cols"] > *', 'main .grid > *',
  'main ol > li', 'main figure', 'main form > section',
  'footer [class*="grid-cols"] > *', 'footer > div > p'
].join(',');

const CLASSES = ['reveal', 'reveal-left', 'reveal-right', 'reveal-zoom', 'is-visible'];

export const ScrollEffects = () => {
  const { pathname } = useLocation();
  const [progress, setProgress] = useState(0);
  const [showTop, setShowTop] = useState(false);

  // ---- progress bar + back to top ----
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const h = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(h > 0 ? Math.min(1, window.scrollY / h) : 0);
      setShowTop(window.scrollY > 700);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); if (raf) cancelAnimationFrame(raf); };
  }, [pathname]);

  // ---- reveal on scroll ----
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return undefined;
    const timers = new Set();

    const finish = (el, delay) => {
      el.classList.add('is-visible');
      // drop the helper classes afterwards so hover effects etc. on the element keep working
      const t = setTimeout(() => { CLASSES.forEach((c) => el.classList.remove(c)); el.style.removeProperty('--reveal-delay'); timers.delete(t); }, 1000 + delay);
      timers.add(t);
    };

    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting && en.boundingClientRect.top > 0) return; // still below the fold
        io.unobserve(en.target);
        finish(en.target, parseInt(en.target.style.getPropertyValue('--reveal-delay') || '0', 10));
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -6% 0px' });

    const tag = () => {
      document.querySelectorAll(SELECTOR).forEach((el) => {
        if (el.dataset.rv || el.closest('header, [role="status"], .no-reveal') || el.classList.contains('fade-up') || el.closest('.fade-up')) return;
        el.dataset.rv = '1';
        const parent = el.parentElement;
        const kids = parent ? Array.from(parent.children) : [];
        const idx = Math.max(0, kids.indexOf(el));
        const twoCol = /lg:grid-cols-2|md:grid-cols-2/.test(parent?.className || '') && kids.length === 2;
        const dir = twoCol ? (idx === 0 ? 'reveal-left' : 'reveal-right') : (el.tagName === 'IMG' ? 'reveal-zoom' : '');
        const delay = Math.min(idx, 6) * 90;
        el.style.setProperty('--reveal-delay', `${delay}ms`);
        el.classList.add('reveal');
        if (dir) el.classList.add(dir);
        io.observe(el);
      });
    };

    let raf = 0;
    const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; tag(); }); };
    schedule();
    const mo = new MutationObserver(schedule); // menu, reviews etc. load after the first paint
    mo.observe(document.getElementById('root'), { childList: true, subtree: true });

    return () => { mo.disconnect(); io.disconnect(); timers.forEach(clearTimeout); if (raf) cancelAnimationFrame(raf); };
  }, [pathname]);

  return (
    <>
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] bg-transparent">
        <div className="h-full origin-left bg-gradient-to-r from-gold-600 via-gold-400 to-gold-300" style={{ transform: `scaleX(${progress})` }} />
      </div>
      <button type="button" aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        className={`fixed bottom-5 right-4 z-40 flex h-11 w-11 items-center justify-center rounded-full bg-ink-900 text-gold-400 shadow-soft ring-1 ring-gold-500/40 transition-all duration-300 hover:bg-gold-500 hover:text-ink-950 sm:bottom-6 sm:right-6 ${showTop ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0'}`}>
        <ArrowUp className="h-5 w-5" />
      </button>
    </>
  );
};
