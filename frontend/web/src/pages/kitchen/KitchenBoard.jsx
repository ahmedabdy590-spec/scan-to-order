import { useEffect, useMemo, useState } from 'react';
import api, { errorMessage } from '../../api/axios';
import { useToast } from '../../components/Toast';
import { chime, useLiveOrders } from '../../lib/useLiveOrders';
import { dateTime, minutesSince } from '../../lib/format';

const LATE_MIN = 25;

const NEXT = {
  PLACED: ['ACCEPTED', 'Accept'],
  ACCEPTED: ['PREPARING', 'Start cooking'],
  PREPARING: ['READY', 'Ready'],
};

export default function KitchenBoard() {
  const [toast, showToast] = useToast();
  const [sound, setSound] = useState(true);
  const [, tick] = useState(0);
  const [soldOutOpen, setSoldOutOpen] = useState(false);
  const { orders, error, live, setOrders } = useLiveOrders('?status=PLACED,ACCEPTED,PREPARING,READY', {
    onNew: () => sound && chime(),
  });

  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  const lanes = useMemo(() => {
    const by = (fn) => orders.filter(fn).sort((a, b) => new Date(a.scheduledAt || a.createdAt) - new Date(b.scheduledAt || b.createdAt));
    return [
      ['New', by((o) => o.status === 'PLACED' && !o.scheduledLater)],
      ['Cooking', by((o) => o.status === 'ACCEPTED' || o.status === 'PREPARING')],
      ['Ready for waiter', by((o) => o.status === 'READY')],
      ['Scheduled', by((o) => o.scheduledLater)],
    ];
  }, [orders]);

  const move = async (o, status) => {
    try {
      const { data } = await api.patch(`/admin/orders/${o.id}/status`, { status });
      setOrders((list) => list.map((x) => (x.id === data.id ? data : x)));
    } catch (e) {
      showToast(errorMessage(e), true);
    }
  };

  return (
    <main className="page wide">
      {toast}
      <div className="row between" style={{ margin: '6px 4px 14px' }}>
        <h1 style={{ margin: 0 }}>Kitchen</h1>
        <div className="row">
          <span className={`pill ${live ? 'ok' : 'bad'}`}>{live ? 'Live' : 'Reconnecting…'}</span>
          <label className="row" style={{ display: 'flex', color: 'var(--ink)' }}>
            <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} /> Sound
          </label>
          <button onClick={() => setSoldOutOpen(true)}>Sold out…</button>
        </div>
      </div>
      {error && <p className="glass pad">{error}</p>}
      <div className="board">
        {lanes.map(([title, list]) => (
          <section key={title} className="lane glass" aria-label={title}>
            <h3><span>{title}</span><span className="pill">{list.length}</span></h3>
            {list.length === 0 && <p className="dim center">Nothing here</p>}
            {list.map((o) => <Ticket key={o.id} o={o} onMove={move} />)}
          </section>
        ))}
      </div>
      {soldOutOpen && <SoldOut onClose={() => setSoldOutOpen(false)} showToast={showToast} />}
    </main>
  );
}

function Ticket({ o, onMove }) {
  const mins = minutesSince(o.updatedAt && o.round > 1 ? latestRoundTime(o) : o.createdAt);
  const late = !o.scheduledLater && o.status !== 'READY' && mins >= LATE_MIN;
  const next = NEXT[o.status];
  return (
    <article className={`ticket glass strong${late ? ' late' : ''}`}>
      <div className="row between">
        <b>#{o.number} · {o.location?.label || 'Pre-order'}</b>
        <span className={late ? 'pill warn' : 'dim'}>{o.scheduledLater ? dateTime(o.scheduledAt) : `${mins} min`}</span>
      </div>
      {o.round > 1 && <span className="pill warn" style={{ marginTop: 6 }}>Extra dishes added</span>}
      <ul>
        {o.items.map((i) => (
          <li key={i.id} className={o.round > 1 && i.round === o.round ? 'new' : ''}>
            {i.quantity} × {i.name}
            {i.note && <div className="note">↳ {i.note}</div>}
          </li>
        ))}
      </ul>
      {o.notes && <p className="note">Note: {o.notes}</p>}
      {o.guestName && <p className="dim" style={{ margin: '0 0 8px' }}>For {o.guestName}</p>}
      {next ? (
        <button className={o.status === 'PREPARING' ? 'primary block' : 'light block'} onClick={() => onMove(o, next[0])}>{next[1]}</button>
      ) : (
        <p className="dim" style={{ margin: 0 }}>Waiting for the waiter to serve</p>
      )}
    </article>
  );
}

const latestRoundTime = (o) => o.items.filter((i) => i.round === o.round).map((i) => i.createdAt).sort().at(-1) || o.createdAt;

function SoldOut({ onClose, showToast }) {
  const [menu, setMenu] = useState(null);
  useEffect(() => {
    api.get('/admin/menu').then(({ data }) => setMenu(data)).catch((e) => showToast(errorMessage(e), true));
  }, [showToast]);

  const toggle = async (item) => {
    try {
      const { data } = await api.patch(`/admin/menu-items/${item.id}/availability`, { available: !item.available });
      setMenu((m) => m.map((c) => ({ ...c, items: c.items.map((i) => (i.id === data.id ? data : i)) })));
    } catch (e) {
      showToast(errorMessage(e), true);
    }
  };

  return (
    <div className="backdrop center" onClick={onClose}>
      <div className="modal glass" role="dialog" aria-modal="true" aria-label="Sold out dishes" onClick={(e) => e.stopPropagation()} style={{ width: 'min(94vw, 620px)', maxHeight: '86dvh', overflow: 'auto' }}>
        <div className="row between"><h2 style={{ margin: 0 }}>Sold out</h2><button className="ghost" onClick={onClose}>Done</button></div>
        <p className="dim">Untick a dish to hide it from guests right away.</p>
        {!menu && <p className="empty">Loading…</p>}
        {menu?.map((c) => (
          <div key={c.id}>
            <h4 style={{ margin: '14px 0 6px' }}>{c.name}</h4>
            {c.items.map((i) => (
              <label key={i.id} className="row" style={{ display: 'flex', color: 'var(--ink)', padding: '6px 0' }}>
                <input type="checkbox" checked={i.available} onChange={() => toggle(i)} />
                <span style={{ textDecoration: i.available ? 'none' : 'line-through' }}>{i.name}</span>
              </label>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
