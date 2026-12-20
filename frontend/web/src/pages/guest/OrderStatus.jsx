import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import api, { errorMessage } from '../../api/axios';
import { useSocket } from '../../api/socket';
import TopBar from '../../components/TopBar';
import { useToast } from '../../components/Toast';
import { dateTime, kes, looksLikeKenyanPhone, METHOD_LABEL, STATUS_LABEL } from '../../lib/format';

const FLOW = ['PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED'];

export default function OrderStatus() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [toast, showToast] = useToast();
  const token = localStorage.getItem(`rz_order_token_${id}`);

  const load = useCallback(() => api.get(`/orders/${id}`).then(({ data }) => setOrder(data)), [id]);

  useEffect(() => {
    load().catch((e) => setError(errorMessage(e)));
  }, [load]);

  useSocket({
    watchOrderId: id,
    handlers: {
      'order.updated': (o) => o.id === id && setOrder(o),
      'payment.updated': (p) => p.orderId === id && load().catch(() => {}),
      connect: () => load().catch(() => {}),
    },
  });

  const cancel = async () => {
    try {
      const { data } = await api.post(`/orders/${id}/cancel`);
      setOrder(data);
    } catch (e) {
      showToast(errorMessage(e), true);
    }
  };

  if (error) return <><TopBar /><main className="page"><div className="glass pad-lg center" style={{ marginTop: 30 }}><p>{error}</p></div></main></>;
  if (!order) return <><TopBar /><main className="page"><p className="empty">Loading your order…</p></main></>;

  const where = order.location?.label || (order.booking ? `Booking ${order.booking.reference}` : '');
  const stepIndex = FLOW.indexOf(order.status);
  const rounds = [...new Set(order.items.map((i) => i.round))];
  const closed = order.status === 'PAID' || order.status === 'CANCELLED';

  return (
    <>
      {toast}
      <TopBar title={where} to={token ? `/t/${token}` : '/'} />
      <main className="page">
        <section className="glass pad-lg" style={{ marginTop: 6 }}>
          <div className="row between">
            <h1 style={{ margin: 0 }}>Order #{order.number}</h1>
            <span className={`pill ${order.status === 'PAID' ? 'ok' : order.status === 'CANCELLED' ? 'bad' : 'warn'}`}>{STATUS_LABEL[order.status]}</span>
          </div>
          {order.scheduledAt && <p className="muted" style={{ marginTop: 6 }}>Delivery: {dateTime(order.scheduledAt)}</p>}
          {!closed && (
            <div className="steps" aria-label={`Status: ${STATUS_LABEL[order.status]}`}>
              {FLOW.map((s, i) => (
                <div key={s} className={i < stepIndex || order.status === 'SERVED' ? 'done' : i === stepIndex ? 'now' : ''}>{STATUS_LABEL[s]}</div>
              ))}
            </div>
          )}
          <p style={{ margin: 0 }}>{message(order)}</p>
        </section>

        {order.canPay && <PayPanel order={order} onPaid={load} showToast={showToast} />}
        {order.pendingPayment && !order.canPay && <PendingPayment order={order} onDone={load} />}

        <section className="glass pad-lg" style={{ marginTop: 14 }}>
          <h3>Your bill</h3>
          {rounds.map((r) => (
            <div key={r}>
              {rounds.length > 1 && <p className="dim" style={{ margin: '10px 0 4px' }}>{r === 1 ? 'First order' : `Added (${r})`}</p>}
              {order.items.filter((i) => i.round === r).map((i) => (
                <div key={i.id} className="row between" style={{ padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,.1)', flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                  <span style={{ flex: 1 }}>{i.quantity} × {i.name}{i.note && <small className="dim" style={{ display: 'block' }}>{i.note}</small>}</span>
                  <span style={{ whiteSpace: 'nowrap' }}>{kes(i.quantity * i.unitKes)}</span>
                </div>
              ))}
            </div>
          ))}
          <div className="row between" style={{ marginTop: 12, fontSize: 18 }}><b>Total</b><b>{kes(order.totalKes)}</b></div>
          {order.paidKes > 0 && (
            <>
              <div className="row between"><span>Paid</span><span>{kes(order.paidKes)}</span></div>
              <div className="row between"><b>Balance</b><b>{kes(order.balanceKes)}</b></div>
            </>
          )}
          {order.payments.filter((p) => p.status === 'PAID').map((p) => (
            <p key={p.id} className="dim" style={{ margin: '6px 0 0' }}>
              {METHOD_LABEL[p.method]} {kes(p.amountKes)}{p.mpesaReceipt ? ` · receipt ${p.mpesaReceipt}` : ''}
            </p>
          ))}
        </section>

        <div className="row" style={{ marginTop: 14 }}>
          {!closed && !order.pendingPayment && token && (
            <Link className="btn" to={`/t/${token}?add=${order.id}`}>Add more dishes</Link>
          )}
          {order.status === 'PLACED' && order.round === 1 && <button className="danger" onClick={cancel}>Cancel order</button>}
          {closed && token && <Link className="btn primary" to={`/t/${token}`}>Back to the menu</Link>}
        </div>
      </main>
    </>
  );
}

function message(o) {
  switch (o.status) {
    case 'PLACED': return o.scheduledLater ? 'We have your order and will start it in good time.' : 'The kitchen has your order.';
    case 'ACCEPTED': return 'The kitchen accepted your order.';
    case 'PREPARING': return 'Your food is being prepared.';
    case 'READY': return 'Your food is ready and on its way.';
    case 'SERVED': return o.balanceKes > 0 ? 'Enjoy your meal! You can pay whenever you are ready.' : 'Enjoy your meal!';
    case 'PAID': return 'Paid in full. Thank you for dining with us!';
    case 'CANCELLED': return 'This order was cancelled.';
    default: return '';
  }
}

function PayPanel({ order, onPaid, showToast }) {
  const [phone, setPhone] = useState(() => (order.guestPhone ? `0${order.guestPhone.slice(3)}` : localStorage.getItem('rz_phone') || ''));
  const [busy, setBusy] = useState(false);
  const valid = looksLikeKenyanPhone(phone);

  const pay = async () => {
    setBusy(true);
    try {
      localStorage.setItem('rz_phone', phone);
      const { data } = await api.post('/payments/mpesa/stk', { orderId: order.id, phone });
      showToast(data.message);
      await onPaid();
    } catch (e) {
      showToast(errorMessage(e), true);
    } finally {
      setBusy(false);
    }
  };

  const isRoom = order.location?.type === 'ROOM' || order.type !== 'DINE_IN';
  return (
    <section className="glass strong pad-lg" style={{ marginTop: 14 }}>
      <h2>Pay your bill · {kes(order.balanceKes)}</h2>
      <label>M-Pesa phone number
        <input inputMode="tel" autoComplete="tel" placeholder="0712 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </label>
      {!valid && phone.length > 3 && <p className="dim" style={{ marginTop: 6 }}>Enter a Safaricom number like 0712 345 678</p>}
      <button className="mpesa block" style={{ marginTop: 12 }} disabled={!valid || busy} onClick={pay}>
        {busy ? 'Sending prompt…' : `Pay ${kes(order.balanceKes)} with M-Pesa`}
      </button>
      <p className="dim" style={{ marginTop: 10 }}>
        You'll get a prompt on your phone; enter your M-Pesa PIN to finish. Prefer cash or card{isRoom ? ', or charging it to your room' : ''}? Just tell the waiter.
      </p>
    </section>
  );
}

/** Waiting for the guest to enter the PIN. Checks the server every 5 seconds in case a live update is missed. */
function PendingPayment({ order, onDone }) {
  const pending = order.payments.find((p) => p.status === 'PENDING');
  const timer = useRef();
  useEffect(() => {
    if (!pending) return;
    timer.current = setInterval(async () => {
      const { data } = await api.get(`/payments/${pending.id}`).catch(() => ({ data: null }));
      if (data && data.status !== 'PENDING') onDone();
    }, 5000);
    return () => clearInterval(timer.current);
  }, [pending, onDone]);

  return (
    <section className="glass strong pad-lg center" style={{ marginTop: 14 }}>
      <h2>Check your phone</h2>
      <p>Enter your M-Pesa PIN to pay {kes(pending?.amountKes)}.</p>
      <p className="dim">This page updates by itself when the payment goes through.</p>
    </section>
  );
}
