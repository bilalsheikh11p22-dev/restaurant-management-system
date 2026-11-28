import React, { useEffect, useState, useCallback } from 'react';
import { apiFetch, assetUrl } from '../../lib/apiBase';
import { Card, Btn, Badge, Modal, Tabs, PageHeader, Empty, Field, inputCls, money } from '../../components/ui';

const blankItem = (categoryId = '') => ({ name: '', categoryId, description: '', image: '', basePrice: '', variants: [], modifiers: [], allergenInfo: [], prepTimeMinutes: 15, isVegetarian: false, spiceLevel: 0, calories: '', isAvailable: true, isFeatured: false });

const readFile = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
const shrink = async (file) => {
  const src = await readFile(file);
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const k = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
};

export const MenuPanel = () => {
  const [tab, setTab] = useState('items');
  const [cats, setCats] = useState([]);
  const [items, setItems] = useState([]);
  const [filterCat, setFilterCat] = useState('all');
  const [q, setQ] = useState('');
  const [item, setItem] = useState(null);
  const [cat, setCat] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [c, i] = await Promise.all([apiFetch('/menu/categories?all=true'), apiFetch('/menu/items?all=true')]);
      setCats(c.categories); setItems(i.items.filter((x) => !x.isArchived)); setError('');
    } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const act = async (fn) => { try { await fn(); await load(); } catch (e) { alert(e.message); } };

  const shown = items.filter((i) => (filterCat === 'all' || (i.categoryId?._id || i.categoryId) === filterCat) && (!q || i.name.toLowerCase().includes(q.toLowerCase())));

  const upload = async (file, set) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { alert('Please choose a JPG, PNG or WEBP image'); return; }
    setBusy(true);
    try { const r = await apiFetch('/menu/upload', { method: 'POST', body: { image: await shrink(file) } }); set(r.url); } catch (e) { alert(e.message); } finally { setBusy(false); }
  };

  const saveItem = () => act(async () => {
    const { _id, ...b } = item;
    const body = { ...b, categoryId: b.categoryId?._id || b.categoryId, basePrice: Number(b.basePrice), calories: b.calories === '' ? undefined : Number(b.calories),
      variants: b.variants.filter((v) => v.name.trim()).map((v) => ({ name: v.name.trim(), price: Number(v.price) })),
      modifiers: b.modifiers.filter((m) => m.name.trim()).map((m) => ({ name: m.name.trim(), price: Number(m.price || 0) })) };
    delete body.createdAt; delete body.updatedAt; delete body.__v; delete body.recipeId;
    await apiFetch(_id ? `/menu/items/${_id}` : '/menu/items', { method: _id ? 'PATCH' : 'POST', body });
    setItem(null);
  });
  const saveCat = () => act(async () => {
    const { _id, ...b } = cat;
    await apiFetch(_id ? `/menu/categories/${_id}` : '/menu/categories', { method: _id ? 'PATCH' : 'POST', body: { name: b.name, displayOrder: Number(b.displayOrder || 0), image: b.image, isActive: b.isActive !== false } });
    setCat(null);
  });
  const toggle = (i, field) => act(() => apiFetch(field === 'isAvailable' ? `/menu/items/${i._id}/availability` : `/menu/items/${i._id}`, { method: 'PATCH', body: field === 'isAvailable' ? { isAvailable: !i.isAvailable } : { [field]: !i[field] } }));
  const archive = (i) => confirm(`Remove "${i.name}" from the menu?\n\nIt is kept in order history and reviews but disappears from all menus.`) && act(() => apiFetch(`/menu/items/${i._id}`, { method: 'DELETE' }));
  const delCat = (c) => confirm(`Delete category "${c.name}"?`) && act(async () => { const r = await apiFetch(`/menu/categories/${c._id}`, { method: 'DELETE' }); if (r.message) alert(r.message); });

  const setLine = (key, idx, k, v) => setItem((p) => ({ ...p, [key]: p[key].map((x, i) => (i === idx ? { ...x, [k]: v } : x)) }));

  return (
    <div>
      <PageHeader title="Menu Management" subtitle="Dishes, prices, sizes, add-ons, photos and availability - shown on the website, QR menu and POS">
        {tab === 'items' ? <Btn onClick={() => setItem(blankItem(cats[0]?._id))} disabled={!cats.length}>+ Add dish</Btn> : <Btn onClick={() => setCat({ name: '', displayOrder: cats.length + 1, image: '', isActive: true })}>+ Add category</Btn>}
      </PageHeader>
      {error && <p className="text-rose-400 text-xs mb-3">{error}</p>}
      <Tabs value={tab} onChange={setTab} tabs={[['items', `Dishes (${items.length})`], ['categories', `Categories (${cats.length})`]]} />

      {tab === 'items' && (
        <>
          <div className="grid sm:grid-cols-3 gap-2 mb-4">
            <input className={inputCls} placeholder="Search dishes" value={q} onChange={(e) => setQ(e.target.value)} />
            <select className={inputCls} value={filterCat} onChange={(e) => setFilterCat(e.target.value)}><option value="all">All categories</option>{cats.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
          </div>
          {!cats.length && <Empty>Create a category first, then add dishes to it.</Empty>}
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {shown.map((i) => (
              <Card key={i._id}>
                <div className="flex gap-3">
                  <img src={assetUrl(i.image) || 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=300&q=60'} alt="" className="w-20 h-20 rounded-xl object-cover shrink-0" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-white truncate">{i.name}</p>
                    <p className="text-[11px] text-slate-400">{i.categoryId?.name} · {money(i.basePrice)}{i.variants?.length ? ` · ${i.variants.length} sizes` : ''}</p>
                    <div className="flex flex-wrap gap-1 mt-1.5"><Badge tone={i.isAvailable ? 'green' : 'red'}>{i.isAvailable ? 'available' : 'sold out'}</Badge>{i.isFeatured && <Badge tone="amber">featured</Badge>}{i.isVegetarian && <Badge tone="green">veg</Badge>}</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  <Btn variant="ghost" onClick={() => setItem({ ...blankItem(), ...i, categoryId: i.categoryId?._id || i.categoryId, allergenInfo: i.allergenInfo || [], variants: i.variants || [], modifiers: i.modifiers || [], calories: i.calories ?? '' })}>Edit</Btn>
                  <Btn variant="ghost" onClick={() => toggle(i, 'isAvailable')}>{i.isAvailable ? 'Mark sold out' : 'Mark available'}</Btn>
                  <Btn variant="ghost" onClick={() => toggle(i, 'isFeatured')}>{i.isFeatured ? 'Unfeature' : 'Feature'}</Btn>
                  <Btn variant="danger" onClick={() => archive(i)}>Remove</Btn>
                </div>
              </Card>
            ))}
          </div>
          {cats.length > 0 && shown.length === 0 && <Empty>No dishes found.</Empty>}
        </>
      )}

      {tab === 'categories' && (
        <Card>
          {cats.length === 0 ? <Empty>No categories yet.</Empty> : cats.map((c) => (
            <div key={c._id} className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-slate-700/50 last:border-0 text-xs text-slate-200">
              <span className="flex items-center gap-3"><span className="w-6 text-slate-500">{c.displayOrder}</span><strong className="text-sm">{c.name}</strong><Badge tone={c.isActive ? 'green' : 'slate'}>{c.isActive ? 'visible' : 'hidden'}</Badge><span className="text-slate-500">{items.filter((i) => (i.categoryId?._id || i.categoryId) === c._id).length} dishes</span></span>
              <span className="flex gap-1.5"><Btn variant="ghost" onClick={() => setCat(c)}>Edit</Btn><Btn variant="ghost" onClick={() => act(() => apiFetch(`/menu/categories/${c._id}`, { method: 'PATCH', body: { isActive: !c.isActive } }))}>{c.isActive ? 'Hide' : 'Show'}</Btn><Btn variant="danger" onClick={() => delCat(c)}>Delete</Btn></span>
            </div>
          ))}
        </Card>
      )}

      {cat && (
        <Modal title={cat._id ? 'Edit category' : 'New category'} onClose={() => setCat(null)}>
          <div className="space-y-3">
            <Field label="Name *"><input className={inputCls} value={cat.name} onChange={(e) => setCat({ ...cat, name: e.target.value })} /></Field>
            <Field label="Display order"><input type="number" className={inputCls} value={cat.displayOrder} onChange={(e) => setCat({ ...cat, displayOrder: e.target.value })} /></Field>
            <Field label="Image (shown on the website homepage)">
              <div className="flex gap-2"><input className={inputCls} value={cat.image || ''} onChange={(e) => setCat({ ...cat, image: e.target.value })} placeholder="Paste an image link…" /><label className="px-3 py-2 rounded-xl bg-slate-700 text-xs font-bold cursor-pointer shrink-0">Upload<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => upload(e.target.files[0], (u) => setCat((p) => ({ ...p, image: u })))} /></label></div>
            </Field>
            <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setCat(null)}>Cancel</Btn><Btn onClick={saveCat} disabled={!cat.name.trim()}>Save</Btn></div>
          </div>
        </Modal>
      )}

      {item && (
        <Modal title={item._id ? `Edit ${item.name}` : 'New dish'} onClose={() => setItem(null)} wide>
          <div className="grid md:grid-cols-2 gap-3">
            <Field label="Dish name *"><input className={inputCls} value={item.name} onChange={(e) => setItem({ ...item, name: e.target.value })} /></Field>
            <Field label="Category *"><select className={inputCls} value={item.categoryId} onChange={(e) => setItem({ ...item, categoryId: e.target.value })}>{cats.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select></Field>
            <Field label="Base price (Rs.) *"><input type="number" min="0" className={inputCls} value={item.basePrice} onChange={(e) => setItem({ ...item, basePrice: e.target.value })} /></Field>
            <Field label="Prep time (min)"><input type="number" min="1" className={inputCls} value={item.prepTimeMinutes} onChange={(e) => setItem({ ...item, prepTimeMinutes: Number(e.target.value) })} /></Field>
            <div className="md:col-span-2"><Field label="Description"><textarea className={`${inputCls} h-20`} value={item.description || ''} onChange={(e) => setItem({ ...item, description: e.target.value })} /></Field></div>
            <div className="md:col-span-2"><Field label="Photo">
              <div className="flex gap-3 items-center">
                {item.image && <img src={assetUrl(item.image)} alt="" className="w-16 h-16 rounded-xl object-cover" />}
                <input className={inputCls} value={item.image || ''} onChange={(e) => setItem({ ...item, image: e.target.value })} placeholder="Paste an image link…" />
                <label className="px-3 py-2 rounded-xl bg-slate-700 text-xs font-bold cursor-pointer shrink-0">{busy ? 'Uploading…' : 'Upload'}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => upload(e.target.files[0], (u) => setItem((p) => ({ ...p, image: u })))} /></label>
              </div></Field></div>

            <div className="md:col-span-2">
              <p className="text-xs font-bold text-slate-400 mb-1">Sizes / variants <span className="font-normal text-slate-500">(price replaces the base price)</span></p>
              {item.variants.map((v, i) => <div key={i} className="grid grid-cols-12 gap-2 mb-2"><input className={`${inputCls} col-span-6`} placeholder="e.g. Large" value={v.name} onChange={(e) => setLine('variants', i, 'name', e.target.value)} /><input type="number" className={`${inputCls} col-span-5`} placeholder="Price" value={v.price} onChange={(e) => setLine('variants', i, 'price', e.target.value)} /><button className="col-span-1 text-rose-400" onClick={() => setItem({ ...item, variants: item.variants.filter((_, k) => k !== i) })}>×</button></div>)}
              <Btn variant="ghost" onClick={() => setItem({ ...item, variants: [...item.variants, { name: '', price: item.basePrice || '' }] })}>+ Add size</Btn>
            </div>
            <div className="md:col-span-2">
              <p className="text-xs font-bold text-slate-400 mb-1">Add-ons / extras</p>
              {item.modifiers.map((m, i) => <div key={i} className="grid grid-cols-12 gap-2 mb-2"><input className={`${inputCls} col-span-6`} placeholder="e.g. Extra cheese" value={m.name} onChange={(e) => setLine('modifiers', i, 'name', e.target.value)} /><input type="number" className={`${inputCls} col-span-5`} placeholder="Extra price" value={m.price} onChange={(e) => setLine('modifiers', i, 'price', e.target.value)} /><button className="col-span-1 text-rose-400" onClick={() => setItem({ ...item, modifiers: item.modifiers.filter((_, k) => k !== i) })}>×</button></div>)}
              <Btn variant="ghost" onClick={() => setItem({ ...item, modifiers: [...item.modifiers, { name: '', price: 0 }] })}>+ Add extra</Btn>
            </div>

            <Field label="Allergens (comma separated)"><input className={inputCls} value={(item.allergenInfo || []).join(', ')} onChange={(e) => setItem({ ...item, allergenInfo: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} placeholder="Nuts, Dairy, Gluten" /></Field>
            <div className="grid grid-cols-2 gap-3"><Field label="Spice (0-3)"><input type="number" min="0" max="3" className={inputCls} value={item.spiceLevel} onChange={(e) => setItem({ ...item, spiceLevel: Number(e.target.value) })} /></Field><Field label="Calories"><input type="number" className={inputCls} value={item.calories} onChange={(e) => setItem({ ...item, calories: e.target.value })} /></Field></div>
            <div className="md:col-span-2 flex flex-wrap gap-5 text-xs text-slate-200">
              {[['isVegetarian', 'Vegetarian'], ['isAvailable', 'Available to order'], ['isFeatured', "Chef's pick (homepage)"]].map(([k, l]) => <label key={k} className="flex items-center gap-2"><input type="checkbox" className="accent-orange-500" checked={!!item[k]} onChange={(e) => setItem({ ...item, [k]: e.target.checked })} />{l}</label>)}
            </div>
          </div>
          <div className="flex justify-end gap-2 mt-5"><Btn variant="ghost" onClick={() => setItem(null)}>Cancel</Btn><Btn onClick={saveItem} disabled={!item.name.trim() || item.basePrice === '' || !item.categoryId}>Save dish</Btn></div>
        </Modal>
      )}
    </div>
  );
};
