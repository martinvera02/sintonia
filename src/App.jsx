import { Suspense, lazy, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { rememberInvite } from './lib/invite';
import Layout from './components/Layout';
import ConsentGate from './components/Consent';
import { Logo } from './components/ui';
import Login from './pages/Login';
import Soulmates from './pages/Soulmates';
import { LEGAL } from './lib/legal';

// Pantallas que no hacen falta al abrir la app: se cargan cuando se visitan
const ImportMusic = lazy(() => import('./pages/ImportMusic'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Matches = lazy(() => import('./pages/Matches'));
const Game = lazy(() => import('./pages/Game'));
const Profile = lazy(() => import('./pages/Profile'));
const Invite = lazy(() => import('./pages/Invite'));
const Legal = lazy(() => import('./pages/Legal'));
const Artist = lazy(() => import('./pages/Artist'));
const Admin = lazy(() => import('./pages/Admin'));
const NotFound = lazy(() => import('./pages/NotFound'));

const needsConsent = (p) => !p.terms_accepted_at || (p.mode !== 'amistad' && !p.sensitive_consent_at);

export default function App() {
  return (
    <Suspense fallback={<div className="splash"><Logo onDark /></div>}>
      <AppScreens />
    </Suspense>
  );
}

function AppScreens() {
  const { session, profile, profileError, loading, recovery, refreshProfile, signOut } = useAuth();
  const { pathname } = useLocation();

  // Si llega por un enlace /s/:code, lo recordamos durante el registro y la importación
  useEffect(() => { rememberInvite(pathname); }, [pathname]);

  // Páginas legales: siempre accesibles, con o sin sesión
  if (pathname === '/privacidad') return <Legal kind="privacy" />;
  if (pathname === '/terminos') return <Legal kind="terms" />;
  // Páginas públicas por artista: también sin sesión (se comparten fuera de la app)
  if (pathname.startsWith('/artista/')) {
    return <Routes><Route path="/artista/:slug" element={<Artist />} /></Routes>;
  }

  if (loading) {
    return (
      <div className="splash">
        <Logo onDark />
      </div>
    );
  }

  // Viene del enlace de "recuperar contraseña": lo primero es elegir una nueva
  if (session && recovery) return <ResetPassword />;

  if (!session) {
    // Sin sesión: las rutas de la app llevan al acceso; cualquier otra cosa es un 404
    return isAppPath(pathname) ? <Login /> : <NotFound standalone />;
  }

  // Hay sesión pero no pudimos cargar el perfil: NO es lo mismo que no tener perfil
  if (profileError && !profile) {
    return (
      <div className="fatal">
        <Logo onDark />
        <div className="fatal-body">
          <h1>No llega la señal</h1>
          <p>{profileError}</p>
          <button className="btn signal big" onClick={refreshProfile}>Reintentar</button>
          <button className="btn text on-dark" onClick={signOut}>Cerrar sesión</button>
        </div>
      </div>
    );
  }

  if (!profile) return <Onboarding />;

  if (profile.suspended_at) {
    return (
      <div className="fatal">
        <Logo onDark />
        <div className="fatal-body">
          <h1>Tu cuenta está suspendida</h1>
          <p>{profile.suspension_reason ? `Motivo: ${profile.suspension_reason}.` : 'Has incumplido las normas de convivencia.'} Mientras dure, nadie puede verte ni conectar contigo.</p>
          <p>Si crees que es un error, escribe a {LEGAL.contact}.</p>
          <button className="btn signal big" onClick={signOut}>Cerrar sesión</button>
        </div>
      </div>
    );
  }
  if (needsConsent(profile)) return <ConsentGate />;

  // Sin música importada no se puede calcular nada: forzamos el paso
  if (!profile.last_import_at) {
    return (
      <Routes>
        <Route path="*" element={<ImportMusic firstTime />} />
      </Routes>
    );
  }

  return (
    <Routes>
      {/* El juego ocupa toda la pantalla, sin dock */}
      <Route path="/juego/:id" element={<Game />} />
      <Route element={<Layout />}>
        <Route path="/" element={<Soulmates />} />
        <Route path="/matches" element={<Matches />} />
        <Route path="/perfil" element={<Profile />} />
        <Route path="/importar" element={<ImportMusic />} />
        <Route path="/s/:code" element={<Invite />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

// Rutas que existen dentro de la app (con o sin sesión todavía)
const APP_PATHS = ['/', '/matches', '/perfil', '/importar', '/admin'];
function isAppPath(path) {
  const p = path.replace(/\/+$/, '') || '/';
  return APP_PATHS.includes(p) || p.startsWith('/s/') || p.startsWith('/juego/');
}

