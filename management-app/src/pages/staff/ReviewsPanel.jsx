import React, { useEffect, useState, useCallback } from 'react';
import { ThumbsUp, ThumbsDown } from 'lucide-react';
import { apiFetch, assetUrl } from '../../lib/apiBase';
import { Card, Stat, Btn, Badge, Modal, Tabs, PageHeader, Empty, Stars, inputCls, fmtDate } from '../../components/ui';

const statusTone = { published: 'green', hidden: 'slate', flagged: 'red' };

export const ReviewsPanel = () => {
  const [tab, setTab] = useState('reviews');
  const [stats, setStats] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [feedback, setFeedback] = useState([]);
  const [filters, setFilters] = useState({ rating: '', status: '', source: '', from: '', to: '', q: '' });
  const [replyFor, setReplyFor] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [historyFor, setHistoryFor] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
      const [r, s, f] = await Promise.all([apiFetch(`/reviews?${qs}`), apiFetch('/reviews/stats?days=30'), apiFetch('/reviews/feedback')]);
      setReviews(r.reviews); setStats(s.stats); setFeedback(f.feedback); setError('');
    } catch (e) { setError(e.message); }
  }, [filters]);

  useEffect(() => { load(); }, [load]);

  const moderate = async (id, status) => {
    const note = status === 'published' ? undefined : prompt(`Optional note for ${status}:`) || undefined;
    try { await apiFetch(`/reviews/${id}/moderate`, { method: 'PATCH', body: { status, note } }); load(); } catch (e) { alert(e.message); }
  };
  const sendReply = async () => {
    try { await apiFetch(`/reviews/${replyFor._id}/reply`, { method: 'POST', body: { text: replyText } }); setReplyFor(null); setReplyText(''); load(); }
    catch (e) { alert(e.message); }
  };

  const maxBar = stats ? Math.max(1, ...Object.values(stats.breakdown)) : 1;
  const set = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });

  return (
    <div>
      <PageHeader title="Reviews & Ratings" subtitle="Moderate customer reviews from QR dine-in and home-delivery orders">
        <Btn variant="ghost" onClick={load}>Refresh</Btn>
      </PageHeader>
      {error && <p className="text-rose-400 text-xs mb-3">{error}</p>}

      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          <Stat label="Average rating (30d)" value={stats.count ? `${stats.average} ★` : '-'} hint={`${stats.count} published reviews`} tone="good" />
          <Stat label="Positive (4-5★)" value={stats.trend.reduce((s, t) => s + t.positive, 0)} tone="good" />
          <Stat label="Negative (1-2★)" value={stats.trend.reduce((s, t) => s + t.negative, 0)} tone="bad" />
          <Stat label="Waiting moderation" value={stats.pendingModeration} tone={stats.pendingModeration ? 'warn' : 'default'} hint="flagged reviews" />
        </div>
      )}

      <Tabs value={tab} onChange={setTab} tabs={[['reviews', 'All reviews'], ['insights', 'Insights'], ['feedback', 'Order feedback']]} />

      {tab === 'insights' && stats && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Card title="Rating breakdown">
            {[5, 4, 3, 2, 1].map((n) => (
              <div key={n} className="flex items-center gap-3 mb-2 text-xs">
                <span className="w-8 text-slate-300">{n} ★</span>
                <div className="flex-1 h-2.5 rounded-full bg-slate-700 overflow-hidden">
                  <div className="h-full bg-amber-400" style={{ width: `${(stats.breakdown[n] / maxBar) * 100}%` }} />
                </div>
                <span className="w-8 text-right text-slate-400">{stats.breakdown[n]}</span>
              </div>
            ))}
          </Card>
          <Card title="By order source">
            {stats.bySource.length ? stats.bySource.map((s) => (
              <div key={s.source} className="flex justify-between text-xs py-1.5 border-b border-slate-700/50 last:border-0">
                <span className="text-slate-300">{s.source === 'QR' ? 'QR dine-in' : s.source === 'WEBSITE' ? 'Home delivery' : 'POS'}</span>
                <span className="text-white font-bold">{s.average} ★ <span className="text-slate-500 font-normal">({s.count})</span></span>
              </div>
            )) : <Empty>No data yet</Empty>}
          </Card>
          <Card title="Highest rated items">
            {stats.topRated.length ? stats.topRated.map((i) => (
              <div key={i.menuItemId} className="flex justify-between text-xs py-1.5"><span className="text-slate-200">{i.name}</span><span className="text-emerald-400 font-bold">{i.average} ★ ({i.count})</span></div>
            )) : <Empty>No data yet</Empty>}
          </Card>
          <Card title="Lowest rated items">
            {stats.lowestRated.length ? stats.lowestRated.map((i) => (
              <div key={i.menuItemId} className="flex justify-between text-xs py-1.5"><span className="text-slate-200">{i.name}</span><span className="text-rose-400 font-bold">{i.average} ★ ({i.count})</span></div>
            )) : <Empty>No data yet</Empty>}
          </Card>
          <Card title="Feedback trend (daily)" className="lg:col-span-2">
            {stats.trend.length ? (
              <div className="flex items-end gap-1 h-32">
                {stats.trend.map((t) => (
                  <div key={t.date} className="flex-1 flex flex-col items-center justify-end group" title={`${t.date}: ${t.average}★ (${t.count})`}>
                    <div className={`w-full rounded-t ${t.average >= 4 ? 'bg-emerald-500' : t.average >= 3 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ height: `${(t.average / 5) * 100}%` }} />
                  </div>
                ))}
              </div>
            ) : <Empty>No reviews in this period</Empty>}
          </Card>
        </div>
      )}

      {tab === 'reviews' && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-6 gap-2 mb-4">
            <select className={inputCls} value={filters.rating} onChange={set('rating')}><option value="">Any rating</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}</select>
            <select className={inputCls} value={filters.status} onChange={set('status')}><option value="">Any status</option><option value="published">Published</option><option value="hidden">Hidden</option><option value="flagged">Flagged</option></select>
            <select className={inputCls} value={filters.source} onChange={set('source')}><option value="">Any source</option><option value="QR">QR dine-in</option><option value="WEBSITE">Home delivery</option></select>
            <input type="date" className={inputCls} value={filters.from} onChange={set('from')} />
            <input type="date" className={inputCls} value={filters.to} onChange={set('to')} />
            <input className={inputCls} placeholder="Search item / comment" value={filters.q} onChange={set('q')} />
          </div>
          <div className="space-y-3">
            {reviews.length === 0 && <Empty>No reviews match these filters.</Empty>}
            {reviews.map((r) => (
              <Card key={r._id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Stars value={r.rating} />
                      <span className="text-sm font-bold text-white">{r.itemName}</span>
                      <Badge tone={statusTone[r.status]}>{r.status}</Badge>
                      <Badge tone="blue">{r.orderSource === 'QR' ? 'QR dine-in' : r.orderSource === 'WEBSITE' ? 'Delivery' : 'POS'}</Badge>
                      {r.isVerifiedPurchase && <Badge tone="green">Verified</Badge>}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">{r.reviewerName} · {r.orderNumber} · {fmtDate(r.createdAt)} · <ThumbsUp className="mx-0.5 inline h-3 w-3 -mt-0.5" /> {r.helpfulCount} / <ThumbsDown className="mx-0.5 inline h-3 w-3 -mt-0.5" /> {r.notHelpfulCount}</p>
                    {r.comment && <p className="text-xs text-slate-200 mt-2 whitespace-pre-line">{r.comment}</p>}
                    {r.images?.length > 0 && (
                      <div className="flex gap-2 mt-2">{r.images.map((u) => <a key={u} href={assetUrl(u)} target="_blank" rel="noreferrer"><img src={assetUrl(u)} alt="" className="w-16 h-16 rounded-lg object-cover border border-slate-700" /></a>)}</div>
                    )}
                    {r.managerReply?.text && (
                      <div className="mt-3 border-l-2 border-brand-500 pl-3 text-xs text-slate-300">
                        <strong className="text-brand-400">Reply by {r.managerReply.repliedBy}:</strong> {r.managerReply.text}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {r.status !== 'published' && <Btn variant="good" onClick={() => moderate(r._id, 'published')}>Publish</Btn>}
                    {r.status !== 'hidden' && <Btn variant="ghost" onClick={() => moderate(r._id, 'hidden')}>Hide</Btn>}
                    {r.status !== 'flagged' && <Btn variant="danger" onClick={() => moderate(r._id, 'flagged')}>Flag</Btn>}
                    <Btn variant="ghost" onClick={() => { setReplyFor(r); setReplyText(r.managerReply?.text || ''); }}>{r.managerReply?.text ? 'Edit reply' : 'Reply'}</Btn>
                    <Btn variant="ghost" onClick={() => setHistoryFor(r)}>History</Btn>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {tab === 'feedback' && (
        <Card title="Overall order & service feedback">
          {stats?.orderFeedback?.length > 0 && (
            <div className="grid sm:grid-cols-2 gap-3 mb-5">
              {stats.orderFeedback.map((f) => (
                <div key={f.source} className="rounded-xl bg-slate-900/60 border border-slate-700 p-3 text-xs">
                  <p className="font-bold text-white mb-1">{f.source === 'QR' ? 'Dine-in (QR)' : 'Home delivery'} · {f.count} responses</p>
                  {['overall', 'food', 'taste', 'service', 'ambience', 'packaging', 'delivery'].filter((k) => f[k]).map((k) => (
                    <p key={k} className="flex justify-between text-slate-300 capitalize"><span>{k}</span><span className="font-bold">{f[k]} ★</span></p>
                  ))}
                </div>
              ))}
            </div>
          )}
          {feedback.length === 0 ? <Empty>No feedback yet.</Empty> : feedback.map((f) => (
            <div key={f._id} className="py-2.5 border-b border-slate-700/50 last:border-0 text-xs">
              <div className="flex items-center gap-2"><Stars value={f.ratings.overall} /><Badge tone="blue">{f.orderSource}</Badge><span className="text-slate-500">{f.orderNumber} · {fmtDate(f.createdAt)}</span></div>
              {f.comment && <p className="text-slate-300 mt-1">{f.comment}</p>}
            </div>
          ))}
        </Card>
      )}

      {replyFor && (
        <Modal title={`Reply to ${replyFor.reviewerName}`} onClose={() => setReplyFor(null)}>
          <textarea className={`${inputCls} h-28`} maxLength={600} value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Thank the guest, address the concern..." />
          <div className="flex justify-end gap-2 mt-3"><Btn variant="ghost" onClick={() => setReplyFor(null)}>Cancel</Btn><Btn onClick={sendReply}>Post reply</Btn></div>
        </Modal>
      )}
      {historyFor && (
        <Modal title="Moderation & reply history" onClose={() => setHistoryFor(null)}>
          {historyFor.history?.length ? historyFor.history.map((h, i) => (
            <p key={i} className="text-xs text-slate-300 py-1.5 border-b border-slate-800"><strong>{h.action}</strong> · {h.by} · {fmtDate(h.at)}{h.note ? ` — ${h.note}` : ''}</p>
          )) : <Empty>No history.</Empty>}
        </Modal>
      )}
    </div>
  );
};
