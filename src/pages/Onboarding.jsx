import ProfileForm from '../components/ProfileForm';
import { useAuth } from '../context/AuthContext';

export default function Onboarding() {
  const { refreshProfile, signOut } = useAuth();

  return (
    <div className="page narrow">
      <h1>Cuéntanos de ti</h1>
      <p className="muted">Paso 1 de 2 · Después conectamos tu música.</p>
      <ProfileForm isNew submitLabel="Continuar" onSaved={refreshProfile} />
      <button className="btn link" onClick={signOut}>Cerrar sesión</button>
    </div>
  );
}
