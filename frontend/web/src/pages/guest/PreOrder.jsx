import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import api, { errorMessage } from '../../api/axios';
import TopBar from '../../components/TopBar';
import MenuBrowser from '../../components/MenuBrowser';
import CartSheet from '../../components/CartSheet';
import { useToast } from '../../components/Toast';
import { useCart } from '../../lib/cart';
import { dateTime, kes } from '../../lib/format';

/** datetime-local value (phone's local time) for a Date */
const toLocalInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export default function PreOrder() {
  const navigate = useNavigate();
  const [ref, setRef] = useState('');
  const [phone, setPhone] = useState('');
  const [booking, setBooking] = useState(null);
  const [menu, setMenu] = useState(null);
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const cart = useCart('preorder');
  const [toast, showToast] = useToast();

  useEffect(() => {
    if (booking && !menu) api.get('/menu').then(({ data }) => setMenu(data)).catch((e) => showToast(errorMessage(e), true));
  }, [booking, menu, showToast]);

  const verify = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post('/bookings/verify', { reference: ref, phone });
      setBooking(data);
      const arrival = new Date(data.arrivalDate);
      const suggested = new Date(Math.max(arrival.getTime() + 13 * 3600_000, Date.now() + 60 * 60_000));
      setWhen(toLocalInput(suggested));
    } catch (err) {
      showToast(errorMessage(err), true);
    } finally {
      setBusy(false);
    }
  };

  const place = async () => {
    setBusy(true);
    try {
      const { data } = await api.post('/orders', {
        bookingReference: booking.reference,
        bookingPhone: phone,
        scheduledAt: new Date(when).toISOString(),
        items: cart.lines.map((l) => ({ menuItemId: l.id, quantity: l.quantity, ...(l.note.trim() ? { note: l.note.trim() } : {}) })),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      cart.clear();
      navigate(`/order/${data.id}`);
    } catch (err) {
      showToast(errorMessage(err), true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {toast}
      <TopBar title="Order before you arrive" />
      <main className="page">
        {!booking ? (
          <form className="glass pad-lg stack" style={{ marginTop: 16 }} onSubmit={verify}>
            <h1>Order before you arrive</h1>
            <p className="muted">Enter your booking reference and the phone number on your booking. Your food is delivered to your room at the time you choose, and you pay after it's served.</p>
            <label>Booking reference<input id="ref" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="RZN-1001" required autoCapitalize="characters" /></label>
            <label>Phone number<input id="phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0712 345 678" required /></label>
            <button className="primary" disabled={busy}>{busy ? 'Checking…' : 'Continue'}</button>
          </form>
        ) : (
          <>
            <section className="glass pad" style={{ margin: '6px 0 12px' }}>
              <h2 style={{ marginBottom: 2 }}>Karibu, {booking.guestName}</h2>
              <p className="muted" style={{ margin: 0 }}>
                Arriving {dateTime(booking.arrivalDate).split(',').slice(0, 2).join(',')}{booking.roomLabel ? ` · ${booking.roomLabel}` : ''}
              </p>
            </section>
            {menu ? <MenuBrowser menu={menu} cart={cart} /> : <p className="empty">Loading the menu…</p>}
          </>
        )}
      </main>

      {booking && cart.count > 0 && !open && (
        <div className="bottombar">
          <div className="inner glass strong">
            <span><b>{cart.count} items</b> · {kes(cart.total)}</span>
            <span className="spacer" />
            <button className="primary" onClick={() => setOpen(true)}>View order</button>
          </div>
        </div>
      )}
      {open && (
        <CartSheet cart={cart} onClose={() => setOpen(false)}>
          <div className="stack" style={{ marginBottom: 14 }}>
            <label>Deliver at<input type="datetime-local" value={when} min={toLocalInput(new Date(Date.now() + 30 * 60_000))} onChange={(e) => setWhen(e.target.value)} /></label>
            <label>Notes<textarea value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} placeholder="Allergies, flight delays…" /></label>
          </div>
          <button className="primary block" disabled={busy || !when} onClick={place}>{busy ? 'Sending…' : `Place order · ${kes(cart.total)}`}</button>
          <p className="dim center" style={{ marginTop: 10 }}>Nothing to pay now. You pay after it's served.</p>
        </CartSheet>
      )}
    </>
  );
}
