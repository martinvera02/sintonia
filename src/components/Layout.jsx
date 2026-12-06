import { useState } from 'react';
import { NavLink, useLocation, useOutlet } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { Icon, Logo, spring } from './ui';

const TABS = [
  { to: '/', label: 'Sintonía', icon: 'waves' },
  { to: '/matches', label: 'Matches', icon: 'spark' },
  { to: '/perfil', label: 'Tú', icon: 'user' },
];

// Congela el outlet para que la pantalla que sale no cambie mientras se anima
function FrozenOutlet() {
  const outlet = useOutlet();
  const [frozen] = useState(outlet);
  return frozen;
}

export default function Layout() {
  const { profile } = useAuth();
  const location = useLocation();

  return (
    <div className="app">
      <header className="topbar">
        <Logo />
        <span className="province-tag">{profile?.province}</span>
      </header>

      <main className="content">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={location.pathname}>
            <FrozenOutlet />
          </motion.div>
        </AnimatePresence>
      </main>

      <nav className="dock" aria-label="Navegación principal">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'} className="dock-item">
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="dock-pill" className="dock-pill" transition={spring} />}
                <span className="dock-icon"><Icon name={t.icon} /></span>
                <span className="dock-label">{t.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
