import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Onboarding from './pages/Onboarding';
import ImportMusic from './pages/ImportMusic';
import Soulmates from './pages/Soulmates';
import Matches from './pages/Matches';
import Game from './pages/Game';
import Profile from './pages/Profile';

export default function App() {
  const { session, profile, loading } = useAuth();

  if (loading) {
    return <div className="splash">🎧</div>;
  }

  if (!session) return <Login />;
  if (!profile) return <Onboarding />;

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
      <Route element={<Layout />}>
        <Route path="/" element={<Soulmates />} />
        <Route path="/matches" element={<Matches />} />
        <Route path="/juego/:id" element={<Game />} />
        <Route path="/perfil" element={<Profile />} />
        <Route path="/importar" element={<ImportMusic />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
