import { useCallback, useEffect, useState } from 'react';
import api, { errorMessage } from '../../api/axios';
import { useToast } from '../../components/Toast';

const empty = { reference: '', guestName: '', phone: '', roomLabel: '', arrivalDate: '' };

export default function Bookings() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(empty);
  const [toast, showToast] = useToast();

  const load = useCallback(() => api.get('/admin/bookings').then(({ data }) => setRows(data)).catch((e) => showToast(errorMessage(e), true)), [showToast]);
  useEffect(() => { load(); }, [load]);

  const save = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/bookings', {
        ...form,
        roomLabel: form.roomLabel.trim() || undefined,
        arrivalDate: new Date(`${form.arrivalDate}T00:00:00+03:00`).toISOString(),
      });
      setForm(empty);
      showToast('Booking added. The guest can now order before arriving.');
      load();
    } catch (err) {
      showToast(errorMessage(err), true);
    }
  };

  const f = (k) => ({ id: `b-${k}`, value: form[k], onChange: (e) => setForm((s) => ({ ...s, [k]: e.target.value })) });

  return (
    <main className="page wide">
      {toast}
      <h1 style={{ margin: '6px 4px 14px' }}>Bookings</h1>
      <form className="glass pad grid" onSubmit={save}>
        <label>Reference<input required placeholder="RZN-1002" {...f('reference')} /></label>
        <label>Guest name<input required {...f('guestName')} /></label>
        <label>Phone<input required inputMode="tel" placeholder="0712 345 678" {...f('phone')} /></label>
        <label>Room<input placeholder="Room 214" {...f('roomLabel')} /></label>
        <label>Arrival date<input required type="date" {...f('arrivalDate')} /></label>
        <div style={{ alignSelf: 'end' }}><button className="primary block">Add booking</button></div>
      </form>
      <p className="dim" style={{ margin: '10px 4px' }}>Guests order before arriving at <b>/pre-order</b> on the guest site, using the reference and phone number above.</p>
      <section className="glass pad scroll">
        <table>
          <thead><tr><th>Reference</th><th>Guest</th><th>Phone</th><th>Room</th><th>Arrival</th></tr></thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id}><td><b>{b.reference}</b></td><td>{b.guestName}</td><td>0{b.phone.slice(3)}</td><td>{b.roomLabel || '—'}</td><td>{new Date(b.arrivalDate).toLocaleDateString('en-KE', { timeZone: 'Africa/Nairobi' })}</td></tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
