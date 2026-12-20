import { Link } from 'react-router';

export default function TopBar({ title, right, to = '/' }) {
  return (
    <header className="topbar">
      <div className="inner glass">
        <Link to={to} className="brand">
          <img src="/lotus.svg" alt="" />
          <span>Razana</span>
        </Link>
        {title && <span className="dim">· {title}</span>}
        <span className="spacer" />
        {right}
      </div>
    </header>
  );
}
