import React, { useEffect, useState, useCallback } from 'react';
import { Printer, ExternalLink } from 'lucide-react';
import { apiFetch } from '../../lib/apiBase';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { QrCode, qrUrlFor, printQrCards } from '../../components/QrCode';
import { Card, Stat, Btn, Badge, Modal, PageHeader, Empty, Field, inputCls, fmtDate } from '../../components/ui';

const tone = { available: 'green', occupied: 'amber', reserved: 'blue', needs_cleaning: 'red' };
const ENV_QR = import.meta.env.VITE_QR_URL;

export const TablesPanel = () => {
  const { user } = useAuth();
  const socketCtx = useSocket?.() || {};
  const isOwner = user.role === 'owner';
  const [tables, setTables] = useState([]);
  const [base, setBase] = useState(ENV_QR || 'http://localhost:3002');
  const [baseDraft, setBaseDraft] = useState('');
  const [form, setForm] = useState(null);
  const [bulk, setBulk] = useState(null);
  const [view, setView] = useState(null);
  const [restaurant, setRestaurant] = useState('Restaurant');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [t, s] = await Promise.all([apiFetch('/tables'), apiFetch('/settings')]);
      setTables(t.tables);
      if (s.settings.qrSiteUrl && !ENV_QR) setBase(s.settings.qrSiteUrl);
      setBaseDraft((b) => b || s.settings.qrSiteUrl || ENV_QR || 'http://localhost:3002');
      setRestaurant(s.settings.name || 'Restaurant');
      setError('');
    } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const sock = socketCtx.socket; if (!sock) return undefined;
    sock.on('table:status', load);
    return () => sock.off('table:status', load);
  }, [socketCtx.socket, load]);

  const act = async (fn) => { try { await fn(); await load(); } catch (e) { alert(e.message); } };
  const url = (t) => qrUrlFor(base, t.activeQrToken);

  const saveBase = () => act(async () => {
    await apiFetch('/settings', { method: 'PATCH', body: { qrSiteUrl: baseDraft.trim() } });
    setBase(baseDraft.trim());
  });
  const saveTable = () => act(async () => {
    const { _id, ...body } = form;
    if (_id) await apiFetch(`/tables/${_id}`, { method: 'PATCH', body: { tableName: body.tableName, area: body.area, capacity: Number(body.capacity) } });
    else await apiFetch('/tables', { method: 'POST', body: { ...body, capacity: Number(body.capacity) } });
    setForm(null);
  });
  const saveBulk = () => act(async () => {
    for (let i = 0; i < Number(bulk.count); i++) {
      await apiFetch('/tables', { method: 'POST', body: { tableName: `${bulk.prefix}${Number(bulk.start) + i}`, area: bulk.area, capacity: Number(bulk.capacity) } });
    }
    setBulk(null);
  });
  const regenerate = (t) => confirm(`Generate a new QR for table ${t.tableName}?\n\nThe printed code will STOP working and show "QR replaced" to guests.`) && act(() => apiFetch(`/tables/${t._id}/qr`, { method: 'POST' }));
  const closeSession = (t) => confirm(`Close the running session on table ${t.tableName}?`) && act(() => apiFetch(`/tables/${t._id}/close-session`, { method: 'POST' }));
  const remove = (t) => confirm(`Remove table ${t.tableName}? Its QR code will stop working.`) && act(async () => { const r = await apiFetch(`/tables/${t._id}`, { method: 'DELETE' }); if (r.message) alert(r.message); });
  const copy = (t) => { navigator.clipboard?.writeText(url(t)); alert('Link copied'); };
  const download = (t) => {
    import('../../lib/qr').then(({ qrSvg }) => {
      const blob = new Blob([qrSvg(url(t), { border: 4 })], { type: 'image/svg+xml' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `table-${t.tableName}-qr.svg`; a.click();
    });
  };
  const printAll = () => printQrCards(tables.filter((t) => t.activeQrToken).map((t) => ({ name: t.tableName, url: url(t) })), restaurant);

  const count = (s) => tables.filter((t) => t.status === s).length;

  return (
    <div>
      <PageHeader title="Tables & QR Codes" subtitle="Create tables, print their QR codes and manage live table sessions">
        <Btn variant="ghost" onClick={printAll} disabled={!tables.length}><Printer className="mr-1.5 inline h-3.5 w-3.5 -mt-0.5" />Print all QR codes</Btn>
        <Btn variant="ghost" onClick={() => setBulk({ prefix: 'T', start: 1, count: 5, area: 'Main Dining', capacity: 4 })}>+ Add several</Btn>
        <Btn onClick={() => setForm({ tableName: '', area: 'Main Dining', capacity: 4 })}>+ Add table</Btn>
      </PageHeader>
      {error && <p className="text-rose-400 text-xs mb-3">{error}</p>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <Stat label="Tables" value={tables.length} />
        <Stat label="Available" value={count('available')} tone="good" />
        <Stat label="Occupied" value={count('occupied')} tone="warn" />
        <Stat label="Needs cleaning" value={count('needs_cleaning')} tone={count('needs_cleaning') ? 'bad' : 'default'} />
      </div>

      <Card title="Where do your QR codes point?" className="mb-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[260px]">
            <Field label="Public address of the QR ordering website (the 3rd app)">
              <input className={inputCls} value={baseDraft} onChange={(e) => setBaseDraft(e.target.value)} placeholder="https://order.yourrestaurant.com" />
            </Field>
          </div>
          {isOwner && <Btn onClick={saveBase} disabled={!baseDraft.trim() || baseDraft.trim() === base}>Save address</Btn>}
        </div>
        <p className="text-[11px] text-slate-500 mt-2">
          QR codes are generated in your browser (no internet needed). Guests' phones must be able to open this address - on a local network use your computer's IP (e.g. http://192.168.1.10:3002), not "localhost". Changing it after printing means reprinting.
        </p>
      </Card>

      {tables.length === 0 ? <Empty>No tables yet. Click "Add table" or "Add several" to create your floor plan.</Empty> : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {tables.map((t) => (
            <Card key={t._id}>
              <div className="flex gap-4">
                <button onClick={() => setView(t)} className="shrink-0 rounded-xl overflow-hidden bg-white p-1" aria-label={`Enlarge QR for table ${t.tableName}`}>
                  {t.activeQrToken ? <QrCode value={url(t)} size={112} /> : <div className="w-28 h-28 flex items-center justify-center text-[10px] text-slate-500">No QR</div>}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2"><p className="text-lg font-extrabold text-white">Table {t.tableName}</p><Badge tone={tone[t.status]}>{t.status.replace('_', ' ')}</Badge></div>
                  <p className="text-[11px] text-slate-400">{t.area} · {t.capacity} seats</p>
                  {t.currentSessionId && !['closed', 'settled', 'expired'].includes(t.currentSessionId.status) && (
                    <p className="text-[11px] text-amber-300 mt-1">Session open since {fmtDate(t.currentSessionId.openedAt)} · {t.currentSessionId.status.replace('_', ' ')}</p>
                  )}
                  {t.assignedWaiterId && <p className="text-[11px] text-slate-500">Waiter: {t.assignedWaiterId.name}</p>}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-4">
                <Btn variant="ghost" onClick={() => setView(t)}>Show QR</Btn>
                <Btn variant="ghost" onClick={() => printQrCards([{ name: t.tableName, url: url(t) }], restaurant)}>Print</Btn>
                <Btn variant="ghost" onClick={() => copy(t)}>Copy link</Btn>
                <a href={url(t)} target="_blank" rel="noreferrer" className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-700/70 hover:bg-slate-700 text-slate-100">Open <ExternalLink className="ml-0.5 inline h-3 w-3 -mt-0.5" /></a>
                <Btn variant="ghost" onClick={() => setForm({ _id: t._id, tableName: t.tableName, area: t.area, capacity: t.capacity })}>Edit</Btn>
                {t.currentSessionId && !['closed', 'settled', 'expired'].includes(t.currentSessionId.status) && <Btn variant="good" onClick={() => closeSession(t)}>Close session</Btn>}
                <Btn variant="danger" onClick={() => regenerate(t)}>New QR</Btn>
                <Btn variant="danger" onClick={() => remove(t)}>Remove</Btn>
              </div>
            </Card>
          ))}
        </div>
      )}

      {view && (
        <Modal title={`Table ${view.tableName} - QR code`} onClose={() => setView(null)}>
          <div className="bg-white rounded-2xl p-4 mx-auto w-72"><QrCode value={url(view)} size={256} /></div>
          <p className="text-[11px] text-slate-400 break-all mt-3 text-center">{url(view)}</p>
          <div className="flex flex-wrap justify-center gap-2 mt-4">
            <Btn onClick={() => printQrCards([{ name: view.tableName, url: url(view) }], restaurant)}>Print</Btn>
            <Btn variant="ghost" onClick={() => download(view)}>Download SVG</Btn>
            <Btn variant="ghost" onClick={() => copy(view)}>Copy link</Btn>
          </div>
        </Modal>
      )}

      {form && (
        <Modal title={form._id ? 'Edit table' : 'New table'} onClose={() => setForm(null)}>
          <div className="space-y-3">
            <Field label="Table name / number *"><input className={inputCls} value={form.tableName} onChange={(e) => setForm({ ...form, tableName: e.target.value })} placeholder="e.g. 12 or A3" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Area"><input className={inputCls} value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} /></Field>
              <Field label="Seats"><input type="number" min="1" className={inputCls} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} /></Field>
            </div>
            <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setForm(null)}>Cancel</Btn><Btn onClick={saveTable} disabled={!form.tableName.trim()}>Save</Btn></div>
          </div>
        </Modal>
      )}
      {bulk && (
        <Modal title="Add several tables" onClose={() => setBulk(null)}>
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <Field label="Prefix"><input className={inputCls} value={bulk.prefix} onChange={(e) => setBulk({ ...bulk, prefix: e.target.value })} /></Field>
              <Field label="Start no."><input type="number" className={inputCls} value={bulk.start} onChange={(e) => setBulk({ ...bulk, start: e.target.value })} /></Field>
              <Field label="How many"><input type="number" min="1" max="60" className={inputCls} value={bulk.count} onChange={(e) => setBulk({ ...bulk, count: e.target.value })} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Area"><input className={inputCls} value={bulk.area} onChange={(e) => setBulk({ ...bulk, area: e.target.value })} /></Field>
              <Field label="Seats each"><input type="number" className={inputCls} value={bulk.capacity} onChange={(e) => setBulk({ ...bulk, capacity: e.target.value })} /></Field>
            </div>
            <p className="text-[11px] text-slate-400">Creates: {bulk.prefix}{bulk.start} … {bulk.prefix}{Number(bulk.start) + Number(bulk.count) - 1}, each with its own secure QR.</p>
            <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setBulk(null)}>Cancel</Btn><Btn onClick={saveBulk}>Create tables</Btn></div>
          </div>
        </Modal>
      )}
    </div>
  );
};
