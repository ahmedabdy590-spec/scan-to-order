import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../lib/auth';

const LINKS = [
  { to: '/staff', label: 'Orders', end: true, roles: ['WAITER', 'CASHIER', 'MANAGER'] },
  { to: '/kitchen', label: 'Kitchen', roles: ['KITCHEN', 'MANAGER'] },
  { to: '/staff/report', label: 'Sales', roles: ['CASHIER', 'MANAGER'] },
  { to: '/staff/menu', label: 'Menu', roles: ['MANAGER', 'KITCHEN'] },
  { to: '/staff/qr', label: 'Tables & QR', roles: ['MANAGER'] },
  { to: '/staff/bookings', label: 'Bookings', roles: ['CASHIER', 'MANAGER'] },
  { to: '/staff/users', label: 'Staff', roles: ['MANAGER'] },
];

export default function StaffLayout() {
  const { user, logout, can } = useAuth();
  return (
    <>
      <header className="topbar no-print">
        <div className="inner glass" style={{ flexWrap: 'wrap' }}>
          <span className="brand"><img src="/lotus.svg" alt="" /><span>Razana</span></span>
          <nav className="tabs" aria-label="Staff pages">
            {LINKS.filter((l) => can(...l.roles)).map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end}>{l.label}</NavLink>
            ))}
          </nav>
          <span className="spacer" />
          <span className="dim hide-sm">{user?.name} · {user?.role.toLowerCase()}</span>
          <button className="ghost" onClick={logout}>Sign out</button>
        </div>
      </header>
      <Outlet />
    </>
  );
}
