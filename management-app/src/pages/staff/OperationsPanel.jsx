import React, { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '../../lib/apiBase';
import { useAuth } from '../../context/AuthContext';
import { Card, Btn, Badge, Modal, Tabs, PageHeader, Empty, Table, Field, inputCls, money, fmtDate } from '../../components/ui';

const resTone = { pending: 'amber', confirmed: 'blue', seated: 'green', completed: 'slate', cancelled: 'red', no_show: 'red' };

export const OperationsPanel = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState('reservations');
  const [reservations, setReservations] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [tables, setTables] = useState([]);
  const [resForm, setResForm] = useState(null);
  const [expForm, setExpForm] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [r, e, t] = await Promise.all([apiFetch('/reservations'), apiFetch('/expenses'), apiFetch('/tables')]);
      setReservations(r.reservations); setExpenses(e.expenses); setTables(t.tables); setError('');
    } catch (err) { setError(err.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const act = async (fn) => { try { await fn(); await load(); } catch (e) { alert(e.message); } };

  const saveRes = () => act(async () => {
    const t = tables.find((x) => x._id === resForm.tableId);
    await apiFetch('/reservations', { method: 'POST', body: { ...resForm, tableId: resForm.tableId || undefined, tableName: t?.tableName } });
    setResForm(null);
  });
  const saveExp = () => act(async () => {
    const { _id, ...body } = expForm;
    await apiFetch(_id ? `/expenses/${_id}` : '/expenses', { method: _id ? 'PUT' : 'POST', body });
    setExpForm(null);
  });
  const setStatus = (id, status) => act(() => apiFetch(`/reservations/${id}`, { method: 'PATCH', body: { status } }));
  const monthTotal = expenses.filter((e) => new Date(e.date) > new Date(Date.now() - 30 * 86400000)).reduce((s, e) => s + e.amount, 0);

  return (
    <div>
      <PageHeader title="Reservations & Expenses" subtitle="Table bookings and day-to-day restaurant spending">
        {tab === 'reservations'
          ? <Btn onClick={() => setResForm({ guestName: '', phone: '', dateTime: '', partySize: 2, tableId: '', notes: '' })}>+ Reservation</Btn>
          : <Btn onClick={() => setExpForm({ title: '', category: 'Supplies', amount: '', paymentMethod: 'Cash', note: '' })}>+ Expense</Btn>}
      </PageHeader>
      {error && <p className="text-rose-400 text-xs mb-3">{error}</p>}
      <Tabs value={tab} onChange={setTab} tabs={[['reservations', 'Reservations'], ['expenses', 'Expenses']]} />

      {tab === 'reservations' && (
        <Card>
          {reservations.length === 0 ? <Empty>No reservations.</Empty> : (
            <Table head={['When', 'Guest', 'Phone', 'Party', 'Table', 'Status', 'Notes', '']}>
              {reservations.map((r) => (
                <tr key={r._id} className="text-slate-200">
                  <td className="py-2.5 pr-4 whitespace-nowrap font-bold">{fmtDate(r.dateTime)}</td><td className="pr-4">{r.guestName}</td><td className="pr-4">{r.phone}</td>
                  <td className="pr-4">{r.partySize}</td><td className="pr-4">{r.tableName || '-'}</td>
                  <td className="pr-4"><Badge tone={resTone[r.status]}>{r.status.replace('_', ' ')}</Badge></td><td className="pr-4 max-w-[200px] truncate">{r.notes}</td>
                  <td className="flex flex-wrap gap-1 py-2">
                    {r.status === 'pending' && <Btn variant="good" onClick={() => setStatus(r._id, 'confirmed')}>Confirm</Btn>}
                    {['pending', 'confirmed'].includes(r.status) && <><Btn variant="ghost" onClick={() => setStatus(r._id, 'seated')}>Seat</Btn><Btn variant="ghost" onClick={() => setStatus(r._id, 'no_show')}>No-show</Btn><Btn variant="danger" onClick={() => setStatus(r._id, 'cancelled')}>Cancel</Btn></>}
                    {r.status === 'seated' && <Btn variant="ghost" onClick={() => setStatus(r._id, 'completed')}>Complete</Btn>}
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}

      {tab === 'expenses' && (
        <Card title={`Last 30 days: ${money(monthTotal)}`}>
          {expenses.length === 0 ? <Empty>No expenses recorded.</Empty> : (
            <Table head={['Date', 'Title', 'Category', 'Method', 'Amount', 'By', '']}>
              {expenses.map((e) => (
                <tr key={e._id} className="text-slate-200">
                  <td className="py-2.5 pr-4 text-slate-500">{fmtDate(e.date)}</td><td className="pr-4 font-bold">{e.title}</td><td className="pr-4">{e.category}</td>
                  <td className="pr-4">{e.paymentMethod}</td><td className="pr-4 font-bold">{money(e.amount)}</td><td className="pr-4">{e.createdBy}</td>
                  <td className="flex gap-1.5 py-2"><Btn variant="ghost" onClick={() => setExpForm(e)}>Edit</Btn>{user.role === 'owner' && <Btn variant="danger" onClick={() => confirm('Delete this expense?') && act(() => apiFetch(`/expenses/${e._id}`, { method: 'DELETE' }))}>Delete</Btn>}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}

      {resForm && (
        <Modal title="New reservation" onClose={() => setResForm(null)}>
          <div className="space-y-3">
            <Field label="Guest name *"><input className={inputCls} value={resForm.guestName} onChange={(e) => setResForm({ ...resForm, guestName: e.target.value })} /></Field>
            <Field label="Phone *"><input className={inputCls} value={resForm.phone} onChange={(e) => setResForm({ ...resForm, phone: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date & time *"><input type="datetime-local" className={inputCls} value={resForm.dateTime} onChange={(e) => setResForm({ ...resForm, dateTime: e.target.value })} /></Field>
              <Field label="Party size *"><input type="number" min="1" className={inputCls} value={resForm.partySize} onChange={(e) => setResForm({ ...resForm, partySize: e.target.value })} /></Field>
            </div>
            <Field label="Table"><select className={inputCls} value={resForm.tableId} onChange={(e) => setResForm({ ...resForm, tableId: e.target.value })}><option value="">Unassigned</option>{tables.map((t) => <option key={t._id} value={t._id}>{t.tableName} ({t.capacity} seats)</option>)}</select></Field>
            <Field label="Notes"><input className={inputCls} value={resForm.notes} onChange={(e) => setResForm({ ...resForm, notes: e.target.value })} /></Field>
            <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setResForm(null)}>Cancel</Btn><Btn onClick={saveRes}>Save</Btn></div>
          </div>
        </Modal>
      )}
      {expForm && (
        <Modal title={expForm._id ? 'Edit expense' : 'New expense'} onClose={() => setExpForm(null)}>
          <div className="space-y-3">
            <Field label="Title *"><input className={inputCls} value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Category"><select className={inputCls} value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}>{['Supplies', 'Utilities', 'Salaries', 'Rent', 'Maintenance', 'Marketing', 'Other'].map((c) => <option key={c}>{c}</option>)}</select></Field>
              <Field label="Amount (Rs.) *"><input type="number" className={inputCls} value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} /></Field>
            </div>
            <Field label="Paid via"><select className={inputCls} value={expForm.paymentMethod} onChange={(e) => setExpForm({ ...expForm, paymentMethod: e.target.value })}>{['Cash', 'Bank Transfer', 'Card'].map((c) => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Note"><input className={inputCls} value={expForm.note || ''} onChange={(e) => setExpForm({ ...expForm, note: e.target.value })} /></Field>
            <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setExpForm(null)}>Cancel</Btn><Btn onClick={saveExp}>Save</Btn></div>
          </div>
        </Modal>
      )}
    </div>
  );
};
