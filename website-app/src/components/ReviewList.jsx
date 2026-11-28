import React, { useCallback, useEffect, useState } from 'react';
import { ThumbsUp, ThumbsDown, BadgeCheck, Star } from 'lucide-react';
import { api, assetUrl } from '../lib/apiBase';
import { Stars } from './Stars';
import { timeAgo } from '../lib/format';

const voterKey = () => {
  let k = localStorage.getItem('rms_voter');
  if (!k) { k = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now(); localStorage.setItem('rms_voter', k); }
  return k;
};

export const ReviewList = ({ menuItemId, refreshKey = 0 }) => {
  const [data, setData] = useState(null);
  const [sort, setSort] = useState('recent');
  const [page, setPage] = useState(1);
  const [voted, setVoted] = useState({});

  const load = useCallback(() => {
    api(`/public/reviews?menuItemId=${menuItemId}&sort=${sort}&page=${page}&limit=5`).then(setData).catch(() => setData({ reviews: [], summary: { count: 0, breakdown: {} }, pages: 1 }));
  }, [menuItemId, sort, page]);
  useEffect(load, [load, refreshKey]);

  const vote = async (id, helpful) => {
    try { await api(`/public/reviews/${id}/vote`, { method: 'POST', body: { voterKey: voterKey(), helpful } }); setVoted((v) => ({ ...v, [id]: true })); load(); } catch (e) { setVoted((v) => ({ ...v, [id]: true })); }
  };

  if (!data) return <div className="h-32 animate-pulse rounded-2xl bg-cream-200" />;
  const { summary, reviews } = data;

  return (
    <div>
      {summary.count === 0 ? (
        <p className="rounded-2xl bg-cream-100 p-6 text-center text-ink-600">No reviews yet. Order this dish and be the first to share your experience.</p>
      ) : (
        <>
          <div className="mb-8 grid gap-6 rounded-2xl bg-cream-100 p-6 sm:grid-cols-[auto_1fr]">
            <div className="text-center"><p className="font-serif text-5xl font-semibold">{summary.average}</p><Stars value={summary.average} size="text-lg" /><p className="mt-1 text-xs text-ink-600">{summary.count} review{summary.count > 1 ? 's' : ''}</p></div>
            <div className="space-y-1.5">{[5, 4, 3, 2, 1].map((n) => <div key={n} className="flex items-center gap-3 text-xs"><span className="flex w-8 items-center gap-0.5">{n}<Star className="h-3 w-3 fill-current text-gold-500" /></span><div className="h-2 flex-1 overflow-hidden rounded-full bg-ink-900/10"><div className="h-full bg-gold-500" style={{ width: `${summary.count ? ((summary.breakdown[n] || 0) / summary.count) * 100 : 0}%` }} /></div><span className="w-6 text-right text-ink-600">{summary.breakdown[n] || 0}</span></div>)}</div>
          </div>
          <div className="mb-5 flex justify-end"><select className="field !w-auto !py-2 text-xs" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} aria-label="Sort reviews"><option value="recent">Most recent</option><option value="helpful">Most helpful</option><option value="top">Highest rated</option></select></div>
          <ul className="space-y-5">
            {reviews.map((r) => (
              <li key={r.id} className="rounded-2xl bg-white p-6 ring-1 ring-ink-900/5">
                <div className="flex flex-wrap items-center gap-3"><Stars value={r.rating} /><span className="font-semibold">{r.reviewerName}</span>{r.isVerifiedPurchase && <span className="flex items-center gap-1 text-xs font-medium text-emerald-700"><BadgeCheck className="h-4 w-4" />Verified order</span>}<span className="text-xs text-ink-600/70">{timeAgo(r.createdAt)}</span></div>
                {r.comment && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-900/85">{r.comment}</p>}
                {r.images?.length > 0 && <div className="mt-3 flex gap-2">{r.images.map((u) => <a key={u} href={assetUrl(u)} target="_blank" rel="noreferrer"><img src={assetUrl(u)} alt="Guest photo" loading="lazy" className="h-20 w-20 rounded-xl object-cover" /></a>)}</div>}
                {r.managerReply && <div className="mt-4 rounded-xl border-l-4 border-gold-500 bg-cream-100 p-4 text-sm"><p className="mb-1 text-xs font-bold uppercase tracking-wider text-gold-700">Response from the restaurant</p>{r.managerReply.text}</div>}
                <div className="mt-4 flex items-center gap-3 text-xs text-ink-600">
                  <span>Was this helpful?</span>
                  <button disabled={voted[r.id]} onClick={() => vote(r.id, true)} className="flex items-center gap-1 rounded-full px-3 py-1 ring-1 ring-ink-900/15 hover:bg-cream-100 disabled:opacity-50"><ThumbsUp className="h-3.5 w-3.5" />{r.helpfulCount}</button>
                  <button disabled={voted[r.id]} onClick={() => vote(r.id, false)} className="flex items-center gap-1 rounded-full px-3 py-1 ring-1 ring-ink-900/15 hover:bg-cream-100 disabled:opacity-50"><ThumbsDown className="h-3.5 w-3.5" />{r.notHelpfulCount}</button>
                </div>
              </li>
            ))}
          </ul>
          {data.pages > 1 && <div className="mt-6 flex justify-center gap-2">{Array.from({ length: data.pages }, (_, i) => <button key={i} onClick={() => setPage(i + 1)} className={`h-9 w-9 rounded-full text-sm ${page === i + 1 ? 'bg-ink-900 text-gold-400' : 'bg-white ring-1 ring-ink-900/15'}`}>{i + 1}</button>)}</div>}
        </>
      )}
    </div>
  );
};
