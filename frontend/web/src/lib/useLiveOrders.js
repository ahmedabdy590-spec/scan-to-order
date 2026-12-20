import { useCallback, useEffect, useRef, useState } from 'react';
import api, { errorMessage } from '../api/axios';
import { useSocket } from '../api/socket';
import { useAuth } from './auth';

/** Open orders (or a filtered list) kept fresh by Socket.IO, with a 60 s safety refresh. */
export function useLiveOrders(query = '', { onNew } = {}) {
  const { token } = useAuth();
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState('');
  const [live, setLive] = useState(false);
  const debounce = useRef();
  const onNewRef = useRef(onNew);
  onNewRef.current = onNew;

  const latest = useRef(0);

  // Only the newest request may update the list, so a slow old answer can't overwrite a new filter
  const load = useCallback(async () => {
    const n = ++latest.current;
    try {
      const { data } = await api.get(`/admin/orders${query}`);
      if (n !== latest.current) return;
      setOrders(data);
      setError('');
    } catch (e) {
      if (n === latest.current) setError(errorMessage(e));
    }
  }, [query]);

  const loadRef = useRef(load);
  loadRef.current = load;
  const soon = useCallback(() => {
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => loadRef.current(), 250);
  }, []);

  useEffect(() => {
    clearTimeout(debounce.current);
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  useSocket({
    token,
    handlers: {
      'order.created': (o) => { onNewRef.current?.(o); soon(); },
      'order.updated': soon,
      'payment.updated': soon,
      connect: () => { setLive(true); soon(); },
      disconnect: () => setLive(false),
    },
  });

  return { orders, error, live, reload: load, setOrders };
}

/** Short chime for a new order (needs one tap on the page first, a browser rule). */
export function chime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [660, 880].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.15, ctx.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.18 + 0.3);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.18);
      o.stop(ctx.currentTime + i * 0.18 + 0.32);
    });
  } catch { /* no audio */ }
}
