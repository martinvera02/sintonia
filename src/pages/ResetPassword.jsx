import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { humanError } from '../lib/errors';
import { useAuth } from '../context/AuthContext';
import PasswordField, { MIN_PASSWORD, passwordScore } from '../components/PasswordField';
import { Logo, Screen } from '../components/ui';

// Se muestra al abrir el enlace de "recuperar contraseña"
export default function ResetPassword() {
  const { endRecovery, signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (password.length < MIN_PASSWORD) return setError(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`);
    if (passwordScore(password) < 2) return setError('Esa contraseña es floja. Hazla más larga o mezcla números y símbolos.');
    if (password !== confirm) return setError('Las contraseñas no coinciden.');
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(humanError(error));
    endRecovery();
  }

  return (
    <div className="solo">
      <header className="solo-top"><Logo /></header>
      <Screen className="narrow">
        <h1 className="title">Elige una contraseña nueva</h1>
        <p className="lead">Después entrarás directamente en tu cuenta.</p>
        <form className="form" onSubmit={submit}>
          <PasswordField label="Contraseña nueva" value={password} onChange={setPassword} meter autoComplete="new-password" />
          <PasswordField label="Repítela" value={confirm} onChange={setConfirm} autoComplete="new-password" />
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary big" disabled={busy}>{busy ? 'Guardando…' : 'Guardar contraseña'}</button>
        </form>
        <button className="btn text" onClick={signOut}>Cancelar y salir</button>
      </Screen>
    </div>
  );
}
