import { NavLink, Outlet } from 'react-router-dom';

export default function Layout() {
  return (
    <div className="app">
      <header className="topbar">
        <span className="logo">🎧 Sintonía</span>
      </header>
      <main className="content">
        <Outlet />
      </main>
      <nav className="bottomnav">
        <NavLink to="/" end>🔥<span>Almas</span></NavLink>
        <NavLink to="/matches">💬<span>Matches</span></NavLink>
        <NavLink to="/perfil">👤<span>Perfil</span></NavLink>
      </nav>
    </div>
  );
}
