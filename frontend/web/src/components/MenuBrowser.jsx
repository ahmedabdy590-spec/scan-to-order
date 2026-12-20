import { useEffect, useMemo, useRef, useState } from 'react';
import { kes } from '../lib/format';

/** Category chips + dish list with add/remove buttons. */
export default function MenuBrowser({ menu, cart }) {
  const [active, setActive] = useState(menu[0]?.id);
  const [query, setQuery] = useState('');
  const sections = useRef({});

  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      menu
        .map((c) => ({ ...c, items: c.items.filter((i) => !q || `${i.name} ${i.description || ''} ${i.tags.join(' ')}`.toLowerCase().includes(q)) }))
        .filter((c) => c.items.length),
    [menu, q],
  );

  // Highlight the category being scrolled past
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.dataset.id)),
      { rootMargin: '-120px 0px -60% 0px' },
    );
    Object.values(sections.current).forEach((el) => el && obs.observe(el));
    return () => obs.disconnect();
  }, [visible]);

  // Keep the active category chip visible in the chip row
  const chipRow = useRef(null);
  useEffect(() => {
    chipRow.current?.querySelector('.chip.on')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [active]);

  const jump = (id) => {
    setActive(id);
    sections.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <div className="stack glass menu-tools">
        <input type="search" placeholder="Search dishes" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search dishes" />
        <nav className="chips" aria-label="Menu categories" ref={chipRow}>
          {visible.map((c) => (
            <button key={c.id} className={`chip${active === c.id ? ' on' : ''}`} onClick={() => jump(c.id)}>
              {c.name}
            </button>
          ))}
        </nav>
      </div>
      {visible.length === 0 && <div className="empty glass">No dishes match “{query}”.</div>}
      {visible.map((c) => (
        <section key={c.id} data-id={c.id} ref={(el) => (sections.current[c.id] = el)} style={{ scrollMarginTop: 190 }}>
          <h2 style={{ margin: '18px 4px 10px' }}>{c.name}</h2>
          <div className="stack">
            {c.items.map((i) => {
              const qty = cart.qtyOf(i.id);
              return (
                <article key={i.id} className="item glass">
                  {i.imageUrl ? <img className="thumb" src={i.imageUrl} alt="" /> : <div className="thumb" aria-hidden>{i.name[0]}</div>}
                  <div>
                    <h4>{i.name}</h4>
                    {i.description && <p>{i.description}</p>}
                    <div className="row" style={{ gap: 6, marginTop: 4 }}>
                      <span className="price">{kes(i.priceKes)}</span>
                      {i.tags.map((t) => <span key={t} className="pill">{t}</span>)}
                    </div>
                  </div>
                  {qty ? (
                    <div className="qty">
                      <button className="round" aria-label={`One less ${i.name}`} onClick={() => cart.setQty(i.id, qty - 1)}>−</button>
                      <span aria-live="polite">{qty}</span>
                      <button className="round light" aria-label={`One more ${i.name}`} onClick={() => cart.add(i)}>+</button>
                    </div>
                  ) : (
                    <button className="round light" aria-label={`Add ${i.name}`} onClick={() => cart.add(i)}>+</button>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
