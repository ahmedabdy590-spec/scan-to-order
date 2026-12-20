import { useEffect } from 'react';
import { kes } from '../lib/format';

/** Slide-up cart: quantities, notes per dish, then the action button passed in. */
export default function CartSheet({ cart, onClose, children, title = 'Your order' }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="sheet glass" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="row between">
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button className="ghost" onClick={onClose}>Close</button>
        </div>
        {cart.lines.length === 0 && <p className="empty">Your cart is empty.</p>}
        <div className="stack" style={{ margin: '12px 0' }}>
          {cart.lines.map((l) => (
            <div key={l.id} className="glass pad">
              <div className="row between">
                <b>{l.name}</b>
                <span>{kes(l.priceKes * l.quantity)}</span>
              </div>
              <div className="row" style={{ marginTop: 8 }}>
                <div className="qty">
                  <button className="round" aria-label={`One less ${l.name}`} onClick={() => cart.setQty(l.id, l.quantity - 1)}>−</button>
                  <span>{l.quantity}</span>
                  <button className="round light" aria-label={`One more ${l.name}`} onClick={() => cart.setQty(l.id, l.quantity + 1)}>+</button>
                </div>
                <input
                  style={{ flex: 1, minWidth: 160 }}
                  placeholder="Note, e.g. no onions"
                  maxLength={200}
                  value={l.note}
                  onChange={(e) => cart.setNote(l.id, e.target.value)}
                  aria-label={`Note for ${l.name}`}
                />
              </div>
            </div>
          ))}
        </div>
        {cart.lines.length > 0 && (
          <>
            <div className="row between" style={{ fontSize: 18, margin: '6px 2px 14px' }}>
              <b>Total</b>
              <b>{kes(cart.total)}</b>
            </div>
            {children}
          </>
        )}
      </div>
    </div>
  );
}
