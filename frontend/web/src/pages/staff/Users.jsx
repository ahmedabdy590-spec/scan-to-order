import { useCallback, useEffect, useState } from 'react';
import api, { errorMessage } from '../../api/axios';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../lib/auth';

const ROLES = ['WAITER', 'KITCHEN', 'CASHIER', 'MANAGER', 'ADMIN'];
const empty = { name: '', email: '', password: '', role: 'WAITER' };

export default function Users() {
  const { user, can } = useAuth();
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(empty);
  const [reset, setReset] = useState({});
  const [toast, showToast] = useToast();

  const load = useCallback(() => api.get('/admin/users').then(({ data }) => setRows(data)).catch((e) => showToast(errorMessage(e), true)), [showToast]);
  useEffect(() => { load(); }, [load]);

  const add = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/users', form);
      setForm(empty);
      showToast('Staff account created');
      load();
    } catch (err) {
      showToast(errorMessage(err), true);
    }
  };

  const update = async (id, body, msg) => {
    try {
      await api.patch(`/admin/users/${id}`, body);
      if (msg) showToast(msg);
      load();
    } catch (err) {
      showToast(errorMessage(err), true);
    }
  };

  const f = (k) => ({ value: form[k], onChange: (e) => setForm((s) => ({ ...s, [k]: e.target.value })) });

  return (
    <main className="page wide">
      {toast}
      <h1 style={{ margin: '6px 4px 14px' }}>Staff accounts</h1>
      <form className="glass pad grid" onSubmit={add}>
        <label>Name<input required {...f('name')} /></label>
        <label>Email<input required type="email" {...f('email')} /></label>
        <label>Password (8+ characters)<input required type="password" minLength={8} autoComplete="new-password" {...f('password')} /></label>
        <label>Role<select {...f('role')}>{ROLES.filter((r) => r !== 'ADMIN' || can('ADMIN')).map((r) => <option key={r}>{r}</option>)}</select></label>
        <div style={{ alignSelf: 'end' }}><button className="primary block">Add staff</button></div>
      </form>
      <section className="glass pad scroll" style={{ marginTop: 14 }}>
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Active</th><th>New password</th></tr></thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id}>
                <td><b>{u.name}</b></td>
                <td>{u.email}</td>
                <td>
                  <select value={u.role} disabled={u.id === user.id} onChange={(e) => update(u.id, { role: e.target.value })} aria-label={`Role of ${u.name}`}>
                    {ROLES.map((r) => <option key={r}>{r}</option>)}
                  </select>
                </td>
                <td><input type="checkbox" checked={u.active} disabled={u.id === user.id} onChange={() => update(u.id, { active: !u.active })} aria-label={`${u.name} active`} /></td>
                <td>
                  <form className="row" style={{ flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); update(u.id, { password: reset[u.id] }, 'Password changed'); setReset((r) => ({ ...r, [u.id]: '' })); }}>
                    <input type="password" minLength={8} autoComplete="new-password" placeholder="Set new" value={reset[u.id] || ''} onChange={(e) => setReset((r) => ({ ...r, [u.id]: e.target.value }))} style={{ width: 150 }} aria-label={`New password for ${u.name}`} />
                    <button className="ghost" disabled={(reset[u.id] || '').length < 8}>Set</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
