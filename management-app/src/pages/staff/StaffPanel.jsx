import React, { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '../../lib/apiBase';
import { useAuth } from '../../context/AuthContext';
import { Card, Btn, Badge, Modal, PageHeader, Empty, Table, Field, inputCls, fmtDate } from '../../components/ui';

const ROLES = ['owner', 'manager', 'cashier', 'kitchen', 'waiter', 'rider'];

export const StaffPanel = () => {
  const { user } = useAuth();
  const isOwner = user.role === 'owner';
  const [users, setUsers] = useState([]);
  const [zones, setZones] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [u, s] = await Promise.all([apiFetch('/auth/users'), apiFetch('/settings')]);
      setUsers(u.users); setZones((s.settings.zones || []).map((z) => z.name)); setError('');
    } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const act = async (fn) => { try { await fn(); await load(); } catch (e) { alert(e.message); } };

  const save = () => act(async () => {
    const { _id, password, ...rest } = form;
    if (_id) await apiFetch(`/auth/users/${_id}`, { method: 'PUT', body: { ...rest, ...(password ? { password } : {}) } });
    else await apiFetch('/auth/users', { method: 'POST', body: { ...rest, password } });
    setForm(null);
  });
  const toggleZone = (z) => setForm((f) => ({ ...f, serviceZones: f.serviceZones.includes(z) ? f.serviceZones.filter((x) => x !== z) : [...f.serviceZones, z] }));

  return (
    <div>
      <PageHeader title="Staff & Shifts" subtitle="Accounts, roles, shift status and rider service zones">
        {isOwner && <Btn onClick={() => setForm({ name: '', email: '', password: '', role: 'waiter', phone: '', serviceZones: [] })}>+ Add staff</Btn>}
      </PageHeader>
      {error && <p className="text-rose-400 text-xs mb-3">{error}</p>}
      <Card>
        {users.length === 0 ? <Empty>No staff.</Empty> : (
          <Table head={['Name', 'Role', 'Email', 'Phone', 'Shift', 'Status', 'Last login', '']}>
            {users.map((u) => (
              <tr key={u._id} className="text-slate-200">
                <td className="py-2.5 pr-4 font-bold">{u.name}</td><td className="pr-4 capitalize">{u.role}</td><td className="pr-4">{u.email}</td><td className="pr-4">{u.phone}</td>
                <td className="pr-4"><Badge tone={u.onShift ? 'green' : 'slate'}>{u.onShift ? 'on shift' : 'off shift'}</Badge>{u.role === 'rider' && <span className="text-slate-500 ml-2">{u.currentWorkload} active</span>}</td>
                <td className="pr-4"><Badge tone={u.isActive ? 'green' : 'red'}>{u.isActive ? 'active' : 'deactivated'}</Badge></td>
                <td className="pr-4 text-slate-500">{u.lastLoginAt ? fmtDate(u.lastLoginAt) : '-'}</td>
                <td className="flex flex-wrap gap-1.5 py-2">
                  {u.isActive && <Btn variant="ghost" onClick={() => act(() => apiFetch(`/auth/users/${u._id}/shift`, { method: 'PATCH' }))}>{u.onShift ? 'End shift' : 'Start shift'}</Btn>}
                  {isOwner && <Btn variant="ghost" onClick={() => setForm({ ...u, password: '', serviceZones: u.serviceZones || [] })}>Edit</Btn>}
                  {isOwner && u._id !== user.id && <Btn variant={u.isActive ? 'danger' : 'good'} onClick={() => act(() => apiFetch(`/auth/users/${u._id}/active`, { method: 'PATCH', body: { isActive: !u.isActive } }))}>{u.isActive ? 'Deactivate' : 'Reactivate'}</Btn>}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {form && (
        <Modal title={form._id ? `Edit ${form.name}` : 'Add staff member'} onClose={() => setForm(null)}>
          <div className="space-y-3">
            <Field label="Full name *"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            {!form._id && <Field label="Email *"><input type="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>}
            <Field label={form._id ? 'New password (leave empty to keep)' : 'Password * (min 8 characters)'}><input type="password" className={inputCls} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Role"><select className={inputCls} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} disabled={form._id === user.id}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></Field>
              <Field label="Phone"><input className={inputCls} value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            </div>
            {form.role === 'rider' && (
              <Field label="Delivery zones (none selected = all zones)">
                <div className="flex flex-wrap gap-1.5">{zones.map((z) => <button type="button" key={z} onClick={() => toggleZone(z)} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${form.serviceZones.includes(z) ? 'bg-brand-600 text-white' : 'bg-slate-800 text-slate-400'}`}>{z}</button>)}</div>
              </Field>
            )}
            <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setForm(null)}>Cancel</Btn><Btn onClick={save}>Save</Btn></div>
          </div>
        </Modal>
      )}
    </div>
  );
};
