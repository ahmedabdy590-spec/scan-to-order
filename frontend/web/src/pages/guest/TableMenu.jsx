import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import api, { errorMessage } from '../../api/axios';
import { useSocket } from '../../api/socket';
import TopBar from '../../components/TopBar';
import MenuBrowser from '../../components/MenuBrowser';
import CartSheet from '../../components/CartSheet';
import { useToast } from '../../components/Toast';
import { useCart, myOrders } from '../../lib/cart';
import { kes, STATUS_LABEL } from '../../lib/format';

export default function TableMenu() {
  const { token } = useParams();
  const [params] = useSearchParams();
  const addTo = params.get('add'); // adding dishes to an existing order
  const navigate = useNavigate();
  const [location, setLocation] = useState(null);
  const [menu, setMenu] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(() => localStorage.getItem('rz_guest_name') || '');
  const [notes, setNotes] = useState('');
  const [openOrders, setOpenOrders] = useState([]);
  const cart = useCart(token);
  const [toast, showToast] = useToast();

  const loadMenu = useCallback(async () => {
    const { data } = await api.get('/menu');
    setMenu(data);
    cart.sync(new Map(data.flatMap((c) => c.items).map((i) => [i.id, i])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api.get(`/locations/by-token/${token}`)
      .then(({ data }) => setLocation(data))
      .catch((e) => setError(errorMessage(e)));
    loadMenu().catch((e) => setError(errorMessage(e)));
    // Orders this phone placed here that are still open
    Promise.all(myOrders.get(token).map((id) => api.get(`/orders/${id}`).then((r) => r.data).catch(() => null)))
      .then((list) => setOpenOrders(list.filter((o) => o && !['PAID', 'CANCELLED'].includes(o.status))));
  }, [token, loadMenu]);

  useSocket({ handlers: { 'menu.updated': () => loadMenu().catch(() => {}) } });

  const place = async () => {
    setBusy(true);
    try {
      const items = cart.lines.map((l) => ({ menuItemId: l.id, quantity: l.quantity, ...(l.note.trim() ? { note: l.note.trim() } : {}) }));
      let order;
      if (addTo) {
        ({ data: order } = await api.post(`/orders/${addTo}/items`, { items }));
      } else {
        try { localStorage.setItem('rz_guest_name', name.trim()); } catch { /* ignore */ }
        ({ data: order } = await api.post('/orders', {
          qrToken: token,
          items,
          ...(name.trim() ? { guestName: name.trim() } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        }));
      }
      myOrders.add(token, order.id);
      localStorage.setItem(`rz_order_token_${order.id}`, token);
      cart.clear();
      navigate(`/order/${order.id}`);
    } catch (e) {
      showToast(errorMessage(e), true);
      loadMenu().catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return (
      <>
        <TopBar />
        <main className="page"><div className="glass pad-lg center" style={{ marginTop: 30 }}><h2>Sorry</h2><p>{error}</p></div></main>
      </>
    );
  }
  if (!location || !menu) return <><TopBar /><main className="page"><p className="empty">Loading the menu…</p></main></>;

  return (
    <>
      {toast}
      <TopBar title={location.label} />
      <main className="page">
        <section className="glass pad" style={{ margin: '6px 0 12px' }}>
          <h2 style={{ marginBottom: 2 }}>{addTo ? 'Add more dishes' : greeting()}</h2>
          <p className="muted" style={{ margin: 0 }}>
            {addTo ? 'They go on the same bill.' : `Order from ${location.label}. We bring it to you, and you pay after you've been served.`}
          </p>
        </section>
        {!addTo && openOrders.map((o) => (
          <Link key={o.id} to={`/order/${o.id}`} className="glass pad row between" style={{ textDecoration: 'none', color: 'inherit', marginBottom: 12 }}>
            <span><b>Your order #{o.number}</b> · {STATUS_LABEL[o.status]}</span>
            <span className="pill warn">{o.canPay ? 'Pay bill' : 'View'}</span>
          </Link>
        ))}
        <MenuBrowser menu={menu} cart={cart} />
      </main>

      {cart.count > 0 && !open && (
        <div className="bottombar">
          <div className="inner glass strong">
            <span><b>{cart.count} {cart.count === 1 ? 'item' : 'items'}</b> · {kes(cart.total)}</span>
            <span className="spacer" />
            <button className="primary" onClick={() => setOpen(true)}>View order</button>
          </div>
        </div>
      )}

      {open && (
        <CartSheet cart={cart} onClose={() => setOpen(false)} title={addTo ? 'Add to your order' : 'Your order'}>
          {!addTo && (
            <div className="stack" style={{ marginBottom: 14 }}>
              <label>Your name (so the waiter can find you)<input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoComplete="given-name" /></label>
              <label>Anything else for the kitchen?<textarea value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} placeholder="Allergies, timing…" /></label>
            </div>
          )}
          <button className="primary block" disabled={busy} onClick={place}>
            {busy ? 'Sending…' : `${addTo ? 'Add to order' : 'Place order'} · ${kes(cart.total)}`}
          </button>
          <p className="dim center" style={{ marginTop: 10 }}>Nothing to pay now. You pay after you've been served.</p>
        </CartSheet>
      )}
    </>
  );
}

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Africa/Nairobi' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
