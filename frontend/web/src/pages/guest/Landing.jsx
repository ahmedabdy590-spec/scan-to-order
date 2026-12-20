import { Link } from 'react-router';
import TopBar from '../../components/TopBar';

export default function Landing() {
  return (
    <>
      <TopBar right={<Link className="btn ghost" to="/staff/login">Staff</Link>} />
      <main className="page">
        <section className="glass pad-lg" style={{ marginTop: 20 }}>
          <h1>Welcome to Razana Hotel</h1>
          <p className="muted" style={{ fontSize: 18 }}>
            Scan the QR code on your table or in your room to see the menu and order. We bring it to you, and you pay after you've been served.
          </p>
        </section>
        <div className="grid" style={{ marginTop: 16 }}>
          <div className="glass pad-lg">
            <h3>At a table or in your room?</h3>
            <p className="muted">Open your phone camera and point it at the QR code. The menu opens for that table or room.</p>
          </div>
          <div className="glass pad-lg">
            <h3>Arriving soon?</h3>
            <p className="muted">Order room service now with your booking reference, and choose when it's delivered.</p>
            <Link className="btn primary" to="/pre-order">Order before you arrive</Link>
          </div>
        </div>
      </main>
    </>
  );
}
