import { useCallback, useEffect, useState } from 'react';
import api, { errorMessage } from '../../api/axios';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../lib/auth';
import { kes } from '../../lib/format';

const blank = { name: '', description: '', priceKes: '', prepMinutes: 15, tags: '', imageUrl: '' };

export default function MenuEditor() {
  const { can } = useAuth();
  const manager = can('MANAGER');
  const [menu, setMenu] = useState([]);
  const [editing, setEditing] = useState(null); // item id or `new:<categoryId>`
  const [form, setForm] = useState(blank);
  const [newCat, setNewCat] = useState('');
  const [toast, showToast] = useToast();

  const load = useCallback(() => api.get('/admin/menu').then(({ data }) => setMenu(data)).catch((e) => showToast(errorMessage(e), true)), [showToast]);
  useEffect(() => { load(); }, [load]);

  const startEdit = (item, categoryId) => {
    setEditing(item ? item.id : `new:${categoryId}`);
    setForm(item ? { ...item, tags: item.tags.join(', '), description: item.description || '', imageUrl: item.imageUrl || '' } : blank);
  };

  const save = async (e, categoryId) => {
    e.preventDefault();
    const body = {
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      priceKes: Number(form.priceKes),
      prepMinutes: Number(form.prepMinutes) || 0,
      tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
      ...(form.imageUrl.trim() ? { imageUrl: form.imageUrl.trim() } : {}),
    };
    try {
      if (editing.startsWith('new:')) await api.post('/admin/menu-items', { ...body, categoryId });
      else await api.patch(`/admin/menu-items/${editing}`, body);
      setEditing(null);
      showToast('Saved');
      load();
    } catch (err) {
      showToast(errorMessage(err), true);
    }
  };

  const toggle = async (item) => {
    try {
      await api.patch(`/admin/menu-items/${item.id}/availability`, { available: !item.available });
      load();
    } catch (err) {
      showToast(errorMessage(err), true);
    }
  };

  const remove = async (item) => {
    try {
      await api.delete(`/admin/menu-items/${item.id}`);
      setEditing(null);
      load();
    } catch (err) {
      showToast(errorMessage(err), true);
    }
  };

  const addCategory = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/categories', { name: newCat.trim(), sortOrder: menu.length });
      setNewCat('');
      load();
    } catch (err) {
      showToast(errorMessage(err), true);
    }
  };

  const field = (k) => ({ value: form[k], onChange: (e) => setForm((f) => ({ ...f, [k]: e.target.value })) });

  return (
    <main className="page wide">
      {toast}
      <div className="row between" style={{ margin: '6px 4px 14px' }}>
        <h1 style={{ margin: 0 }}>Menu</h1>
        {manager && (
          <form className="row" onSubmit={addCategory}>
            <input placeholder="New category" value={newCat} onChange={(e) => setNewCat(e.target.value)} style={{ width: 200 }} aria-label="New category name" />
            <button className="light" disabled={newCat.trim().length < 2}>Add category</button>
          </form>
        )}
      </div>
      <div className="stack">
        {menu.map((c) => (
          <section key={c.id} className="glass pad">
            <div className="row between">
              <h2 style={{ margin: 0 }}>{c.name}</h2>
              {manager && <button onClick={() => startEdit(null, c.id)}>Add dish</button>}
            </div>
            {editing === `new:${c.id}` && <ItemForm field={field} onSubmit={(e) => save(e, c.id)} onCancel={() => setEditing(null)} />}
            <div className="scroll">
              <table>
                <thead><tr><th>Dish</th><th>Price</th><th className="hide-sm">Prep</th><th>On menu</th><th /></tr></thead>
                <tbody>
                  {c.items.map((i) => (
                    <tr key={i.id}>
                      {editing === i.id ? (
                        <td colSpan={5}>
                          <ItemForm field={field} onSubmit={(e) => save(e, c.id)} onCancel={() => setEditing(null)} onDelete={() => remove(i)} />
                        </td>
                      ) : (
                        <>
                          <td><b>{i.name}</b><div className="dim">{i.description}</div></td>
                          <td>{kes(i.priceKes)}</td>
                          <td className="hide-sm">{i.prepMinutes} min</td>
                          <td><input type="checkbox" checked={i.available} onChange={() => toggle(i)} aria-label={`${i.name} on the menu`} /></td>
                          <td>{manager && <button className="ghost" onClick={() => startEdit(i)}>Edit</button>}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}

function ItemForm({ field, onSubmit, onCancel, onDelete }) {
  return (
    <form className="grid glass strong pad" style={{ margin: '12px 0' }} onSubmit={onSubmit}>
      <label>Name<input required minLength={2} {...field('name')} /></label>
      <label>Price (KES)<input required type="number" min={1} {...field('priceKes')} /></label>
      <label>Prep time (minutes)<input type="number" min={0} max={240} {...field('prepMinutes')} /></label>
      <label>Tags (comma separated)<input placeholder="vegetarian, spicy" {...field('tags')} /></label>
      <label style={{ gridColumn: '1 / -1' }}>Description<input {...field('description')} /></label>
      <label style={{ gridColumn: '1 / -1' }}>Photo link (optional)<input type="url" placeholder="https://…" {...field('imageUrl')} /></label>
      <div className="row">
        <button className="primary">Save</button>
        <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
        {onDelete && <button type="button" className="danger" onClick={onDelete}>Delete</button>}
      </div>
    </form>
  );
}
