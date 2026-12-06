import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { rpc } from '../lib/supabase';
import { Logo, Screen } from './ui';

// Casillas reutilizables
export function TermsCheck({ checked, onChange }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        Acepto las <Link to="/terminos" target="_blank">condiciones de uso</Link> y la{' '}
        <Link to="/privacidad" target="_blank">política de privacidad</Link>.
      </span>
    </label>
  );
}

export function SensitiveCheck({ checked, onChange }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        Consiento que Sintonía use mis preferencias para ligar, que pueden revelar mi orientación sexual,
        solo para emparejarme. Puedo retirarlo pasando a modo Amistad.
      </span>
    </label>
  );
}

// Pantalla única para usuarios creados antes de que existieran los consentimientos
export default function ConsentGate() {
  const { profile, refreshProfile, signOut } = useAuth();
  const needsSensitive = profile.mode !== 'amistad' && !profile.sensitive_consent_at;
  const [terms, setTerms] = useState(false);
  const [sensitive, setSensitive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(asFriendsOnly) {
    setError('');
    if (!terms) return setError('Tienes que aceptar las condiciones y la política de privacidad para seguir.');
    if (needsSensitive && !asFriendsOnly && !sensitive) {
      return setError('Marca el consentimiento o sigue solo en modo Amistad.');
    }
    setBusy(true);
    try {
      await rpc('give_consent', { p_terms: true, p_sensitive: needsSensitive ? !asFriendsOnly : !!profile.sensitive_consent_at });
      await refreshProfile();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <div className="solo">
      <header className="solo-top"><Logo /></header>
      <Screen className="narrow">
        <h1 className="title">Antes de seguir</h1>
        <p className="lead">Hemos publicado nuestras condiciones y la política de privacidad. Necesitamos tu conformidad para continuar.</p>
        <div className="form">
          <TermsCheck checked={terms} onChange={setTerms} />
          {needsSensitive && <SensitiveCheck checked={sensitive} onChange={setSensitive} />}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary big" onClick={() => submit(false)} disabled={busy}>
            {busy ? 'Guardando…' : 'Aceptar y continuar'}
          </button>
          {needsSensitive && (
            <button className="btn ghost" onClick={() => submit(true)} disabled={busy}>
              Seguir solo en modo Amistad
            </button>
          )}
        </div>
        <button className="btn text" onClick={signOut}>Cerrar sesión</button>
      </Screen>
    </div>
  );
}
