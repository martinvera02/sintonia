import ProfileForm from '../components/ProfileForm';
import { useAuth } from '../context/AuthContext';
import { Logo, Screen } from '../components/ui';

export default function Onboarding() {
  const { refreshProfile, signOut } = useAuth();

  return (
    <div className="solo">
      <header className="solo-top">
        <Logo />
        <span className="step-meter" aria-label="Paso 1 de 2"><i className="on" /><i /></span>
      </header>
      <Screen className="narrow">
        <h1 className="title">Preséntate</h1>
        <p className="lead">Esto es lo que verá la gente con la que tengas sintonía. Tu Instagram solo aparece si hacéis match.</p>
        <ProfileForm isNew submitLabel="Seguir: conectar mi música" onSaved={refreshProfile} />
        <button className="btn text" onClick={signOut}>Cerrar sesión</button>
      </Screen>
    </div>
  );
}
