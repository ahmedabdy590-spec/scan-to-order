import { Fragment, useEffect, useMemo, useState } from 'react';
import api, { errorMessage } from '../../api/axios';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../lib/auth';
import { chime, useLiveOrders } from '../../lib/useLiveOrders';
import { kes, METHOD_LABEL, minutesSince, STATUS_LABEL, time, todayNairobi } from '../../lib/format';

const FILTERS = [
  ['open', 'All open', ''],
  ['serve', 'To serve', ''],
  ['pay', 'Waiting to pay', ''],
  ['kitchen', 'In kitchen', ''],
  ['done', 'Paid today', `?status=PAID&date=${todayNairobi()}`],
  ['cancelled', 'Cancelled today', `?status=CANCELLED&date=${todayNairobi()}`],
];

export default function Orders() {
  const { can } = useAuth();
  const [filter, setFilter] = useState('open');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(null);
  const [paying, setPaying] = useState(null);
  const [confirmCancel, setConfirmCancel] = useState(null);
  const [toast, showToast] = useToast();
  const query = FILTERS.find((f) => f[0] === filter)[2];
  const { orders, error, live, reload } = useLiveOrders(query, { onNew: () => chime() });

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders
      .filter((o) =>
        filter === 'serve' ? o.status === 'READY'
          : filter === 'pay' ? o.status === 'SERVED'
          : filter === 'kitchen' ? ['PLACED', 'ACCEPTED', 'PREPARING'].includes(o.status)
          : true,
      )
      .filter((o) => !q || `${o.number} ${o.location?.label || ''} ${o.guestName || ''} ${o.booking?.reference || ''}`.toLowerCase().includes(q))
      .sort((a, b) => rank(a) - rank(b) || new Date(a.createdAt) - new Date(b.createdAt));
  }, [orders, filter, search]);

  const setStatus = async (o, status) => {
    try {
      await api.patch(`/admin/orders/${o.id}/status`, { status });
      setConfirmCancel(null);
      reload();
    } catch (e) {
      showToast(errorMessage(e), true);
    }
  };

  return (
    <main className="page wide">
      {toast}
      {can('MANAGER', 'CASHIER') && <TodayKpis orders={orders} />}
      <section className="glass pad" style={{ marginTop: 14 }}>
        <div className="row between" style={{ marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>Orders</h2>
          <div className="row">
            <span className={`pill ${live ? 'ok' : 'bad'}`}>{live ? 'Live' : 'Reconnecting…'}</span>
            <input type="search" placeholder="Search table, room, name, #" value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: 240 }} aria-label="Search orders" />
          </div>
        </div>
        <div className="chips" role="tablist">
          {FILTERS.map(([key, label]) => (
            <button key={key} role="tab" aria-selected={filter === key} className={`chip${filter === key ? ' on' : ''}`} onClick={() => setFilter(key)}>{label}</button>
          ))}
        </div>
        {error && <p>{error}</p>}
        <div className="scroll">
          <table>
            <thead>
              <tr><th>#</th><th>Where</th><th className="hide-sm">Guest</th><th>Items</th><th>Total</th><th>Status</th><th className="hide-sm">Time</th><th /></tr>
            </thead>
            <tbody>
              {shown.length === 0 && <tr><td colSpan={8} className="empty">No orders here.</td></tr>}
              {shown.map((o) => (
                <Fragment key={o.id}>
                  <tr onClick={() => setExpanded(expanded === o.id ? null : o.id)} style={{ cursor: 'pointer' }}>
                    <td><b>{o.number}</b></td>
                    <td>{o.location?.label || '—'}{o.type === 'PRE_ARRIVAL' && <div className="dim">pre-order</div>}</td>
                    <td className="hide-sm">{o.guestName || '—'}</td>
                    <td>{o.items.reduce((s, i) => s + i.quantity, 0)}</td>
                    <td>{kes(o.totalKes)}{o.paidKes > 0 && o.balanceKes > 0 && <div className="dim">owes {kes(o.balanceKes)}</div>}</td>
                    <td><span className={`pill ${pillClass(o)}`}>{o.pendingPayment ? 'Paying…' : STATUS_LABEL[o.status]}</span></td>
                    <td className="hide-sm">{time(o.createdAt)}<div className="dim">{minutesSince(o.createdAt)} min</div></td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                        {o.status === 'READY' && can('WAITER', 'MANAGER') && <button className="primary" onClick={() => setStatus(o, 'SERVED')}>Served</button>}
                        {o.canPay && can('WAITER', 'CASHIER', 'MANAGER') && <button className="light" onClick={() => setPaying(o)}>Take payment</button>}
                      </div>
                    </td>
                  </tr>
                  {expanded === o.id && (
                    <tr>
                      <td colSpan={8} style={{ background: 'rgba(0,0,0,.12)' }}>
                        <div className="grid">
                          <div>
                            {o.items.map((i) => (
                              <div key={i.id} className="row between"><span>{i.quantity} × {i.name}{i.note && <small> · {i.note}</small>}</span><span>{kes(i.quantity * i.unitKes)}</span></div>
                            ))}
                            {o.notes && <p className="dim" style={{ marginTop: 6 }}>Note: {o.notes}</p>}
                          </div>
                          <div>
                            {o.payments.length === 0 && <p className="dim">No payments yet.</p>}
                            {o.payments.map((p) => (
                              <div key={p.id} className="dim">{METHOD_LABEL[p.method]} {kes(p.amountKes)} · {p.status.toLowerCase()}{p.mpesaReceipt ? ` · ${p.mpesaReceipt}` : ''}{p.resultDesc && p.status === 'FAILED' ? ` (${p.resultDesc})` : ''}</div>
                            ))}
                            {o.handledBy && <p className="dim">Served by {o.handledBy.name}</p>}
                            {!['PAID', 'CANCELLED'].includes(o.status) && o.paidKes === 0 && can('WAITER', 'CASHIER', 'MANAGER') && (
                              confirmCancel === o.id ? (
                                <div className="row" style={{ marginTop: 8 }}>
                                  <span>Cancel order #{o.number}?</span>
                                  <button className="danger" onClick={() => setStatus(o, 'CANCELLED')}>Yes, cancel</button>
                                  <button className="ghost" onClick={() => setConfirmCancel(null)}>No</button>
                                </div>
                              ) : (
                                <button className="danger" style={{ marginTop: 8 }} onClick={() => setConfirmCancel(o.id)}>Cancel order</button>
                              )
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {paying && <TakePayment order={paying} onClose={() => setPaying(null)} onDone={() => { setPaying(null); reload(); showToast('Payment recorded'); }} />}
    </main>
  );
}

const rank = (o) => ({ READY: 0, SERVED: 1, PLACED: 2, ACCEPTED: 3, PREPARING: 3, PAID: 5, CANCELLED: 6 })[o.status] ?? 4;
const pillClass = (o) => (o.status === 'PAID' ? 'ok' : o.status === 'CANCELLED' ? 'bad' : ['READY', 'SERVED'].includes(o.status) ? 'warn' : '');

function TodayKpis({ orders }) {
  const [report, setReport] = useState(null);
  useEffect(() => {
    api.get('/admin/reports/daily').then(({ data }) => setReport(data)).catch(() => {});
  }, [orders]);
  if (!report) return null;
  const tiles = [
    [kes(report.salesKes), 'Sales today'],
    [report.orders, 'Orders today'],
    [report.unpaidServed, 'Served, not paid'],
    [report.avgServeMinutes != null ? `${report.avgServeMinutes} min` : '—', 'Avg time to serve'],
    [report.mpesaShare != null ? `${report.mpesaShare}%` : '—', 'Paid by M-Pesa'],
  ];
  return (
    <div className="kpis">
      {tiles.map(([v, l]) => <div key={l} className="kpi glass"><b>{v}</b><span>{l}</span></div>)}
    </div>
  );
}

function TakePayment({ order, onClose, onDone }) {
  const roomish = order.location?.type === 'ROOM' || !!order.booking;
  const [method, setMethod] = useState('CASH');
  const [amount, setAmount] = useState(order.balanceKes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.post('/admin/payments/manual', { orderId: order.id, method, amountKes: Number(amount) });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="backdrop center" onClick={onClose}>
      <form className="modal glass stack" role="dialog" aria-modal="true" aria-label="Take payment" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2 style={{ margin: 0 }}>Order #{order.number} · {order.location?.label}</h2>
        <p className="muted" style={{ margin: 0 }}>Balance {kes(order.balanceKes)}. Guests can also pay with M-Pesa from their phone.</p>
        <div className="chips">
          {['CASH', 'CARD', ...(roomish ? ['ROOM_CHARGE'] : [])].map((m) => (
            <button type="button" key={m} className={`chip${method === m ? ' on' : ''}`} onClick={() => setMethod(m)}>{METHOD_LABEL[m]}</button>
          ))}
        </div>
        <label>Amount (KES)<input id="amount" type="number" min={1} max={order.balanceKes} value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        {error && <p role="alert" style={{ color: '#ffc4b5', margin: 0 }}>{error}</p>}
        <div className="row">
          <button className="primary" disabled={busy || !(amount > 0)}>{busy ? 'Saving…' : `Record ${METHOD_LABEL[method]} ${kes(amount)}`}</button>
          <button type="button" className="ghost" onClick={onClose}>Close</button>
        </div>
      </form>
    </div>
  );
}
