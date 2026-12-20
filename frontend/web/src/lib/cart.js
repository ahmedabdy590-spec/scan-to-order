import { useEffect, useState } from 'react';

/** Cart kept in this browser per table/room so a refresh doesn't lose it. */
export function useCart(key) {
  const storageKey = `rz_cart_${key}`;
  const [lines, setLines] = useState(() => {
    try { return JSON.parse(localStorage.getItem(storageKey)) || []; } catch { return []; }
  });

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(lines)); } catch { /* private mode */ }
  }, [storageKey, lines]);

  const add = (item) =>
    setLines((ls) => {
      const found = ls.find((l) => l.id === item.id);
      if (found) return ls.map((l) => (l.id === item.id ? { ...l, quantity: Math.min(50, l.quantity + 1) } : l));
      return [...ls, { id: item.id, name: item.name, priceKes: item.priceKes, quantity: 1, note: '' }];
    });
  const setQty = (id, q) => setLines((ls) => (q <= 0 ? ls.filter((l) => l.id !== id) : ls.map((l) => (l.id === id ? { ...l, quantity: Math.min(50, q) } : l))));
  const setNote = (id, note) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, note } : l)));
  const clear = () => setLines([]);
  /** Drop dishes that are no longer on the menu, and refresh prices */
  const sync = (menuItems) =>
    setLines((ls) => ls.filter((l) => menuItems.has(l.id)).map((l) => ({ ...l, priceKes: menuItems.get(l.id).priceKes })));

  const count = lines.reduce((s, l) => s + l.quantity, 0);
  const total = lines.reduce((s, l) => s + l.quantity * l.priceKes, 0);
  const qtyOf = (id) => lines.find((l) => l.id === id)?.quantity || 0;

  return { lines, add, setQty, setNote, clear, sync, count, total, qtyOf };
}

/** Remembers this phone's open orders per table, so the guest can get back to them. */
export const myOrders = {
  get(key) {
    try { return JSON.parse(localStorage.getItem(`rz_orders_${key}`)) || []; } catch { return []; }
  },
  add(key, id) {
    const list = [id, ...myOrders.get(key).filter((x) => x !== id)].slice(0, 5);
    try { localStorage.setItem(`rz_orders_${key}`, JSON.stringify(list)); } catch { /* ignore */ }
  },
};
