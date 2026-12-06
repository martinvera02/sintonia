import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { rpc, supabase } from '../lib/supabase';
import { humanError } from '../lib/errors';
import PasswordField, { MIN_PASSWORD, passwordScore } from './PasswordField';
import { Sheet } from './ui';

const CONFIRM_WORD = 'eliminar';

export default function AccountSettings({ onToast }) {
  const { user, signOut } = useAuth();
  const [sheet, setSheet] = useState(null); // 'password' | 'delete' | null
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const open = (s) => { setSheet(s); setError(''); setPassword(''); setConfirm(''); setWord(''); };
  const close = () => !busy && setSheet(null);

  async function changePassword(e) {
    e.preventDefault();
    setError('');
    if (password.length < MIN_PASSWORD) return setError(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`);
    if (passwordScore(password) < 2) return setError('Esa contraseña es floja. Hazla más larga o mezcla números y símbolos.');
    if (password !== confirm) return setError('Las contraseñas no coinciden.');
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(humanError(error));
    setSheet(null);
    onToast?.('Contraseña cambiada');
  }

  async function deleteAccount(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await rpc('delete_my_account', {}, { retries: 0 });
      await signOut();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <section className="account">
      <h2 className="subtitle">Cuenta</h2>

      <div className="account-row">
        <div><strong>Email</strong><small>{user?.email}</small></div>
      </div>
      <div className="account-row">
        <div><strong>Contraseña</strong><small>Para entrar sin esperar al correo</small></div>
        <button className="btn ghost" onClick={() => open('password')}>Cambiar</button>
      </div>

      <div className="danger-zone">
        <strong>Eliminar mi cuenta</strong>
        <p>Borra tu perfil, tu música, tus matches y tus partidas. No se puede deshacer.</p>
        <button className="btn danger-ghost" onClick={() => open('delete')}>Eliminar cuenta</button>
      </div>

      <Sheet open={sheet === 'password'} onClose={close} label="Cambiar contraseña">
        <form className="sheet-body" onSubmit={changePassword}>
          <h2 className="sheet-title">Nueva contraseña</h2>
          <PasswordField label="Contraseña nueva" value={password} onChange={setPassword} meter autoComplete="new-password" />
          <PasswordField label="Repítela" value={confirm} onChange={setConfirm} autoComplete="new-password" />
          {error && <p className="error" role="alert">{error}</p>}
          <div className="sheet-actions">
            <button type="button" className="btn ghost" onClick={close}>Cancelar</button>
            <button className="btn primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar contraseña'}</button>
          </div>
        </form>
      </Sheet>

      <Sheet open={sheet === 'delete'} onClose={close} label="Eliminar cuenta">
        <form className="sheet-body" onSubmit={deleteAccount}>
          <h2 className="sheet-title">¿Eliminar tu cuenta?</h2>
          <p className="lead">Se borrará todo al momento: perfil, música, matches y partidas. Tus matches dejarán de ver tu Instagram.</p>
          <label className="field">
            <span>Escribe <b>{CONFIRM_WORD}</b> para confirmar</span>
            <input value={word} onChange={(e) => setWord(e.target.value)} autoCapitalize="none" autoComplete="off" />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="sheet-actions">
            <button type="button" className="btn ghost" onClick={close}>Cancelar</button>
            <button className="btn danger" disabled={busy || word.trim().toLowerCase() !== CONFIRM_WORD}>
              {busy ? 'Eliminando…' : 'Eliminar para siempre'}
            </button>
          </div>
        </form>
      </Sheet>
    </section>
  );
}
