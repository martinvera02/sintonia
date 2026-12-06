import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { rpc, supabase } from '../lib/supabase';
import { humanError } from '../lib/errors';
import PasswordField, { MIN_PASSWORD, passwordScore } from './PasswordField';
import { Sheet } from './ui';
import PushCard from './PushCard';
import { Link } from 'react-router-dom';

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

  const [exporting, setExporting] = useState(false);
  async function exportData() {
    setExporting(true);
    try {
      const data = await rpc('export_my_data');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `sintonia-mis-datos-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      onToast?.('Datos descargados');
    } catch (err) {
      onToast?.(err.message);
    } finally {
      setExporting(false);
    }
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

      <PushCard variant="row" />
      <div className="account-row">
        <div><strong>Tus datos</strong><small>Todo lo que Sintonía guarda de ti, en un archivo</small></div>
        <button className="btn ghost" onClick={exportData} disabled={exporting}>{exporting ? 'Preparando…' : 'Descargar'}</button>
      </div>
      <div className="account-row">
        <div><strong>Legal</strong><small>Cómo tratamos tus datos y normas de uso</small></div>
        <span className="legal-inline"><Link to="/privacidad">Privacidad</Link><Link to="/terminos">Condiciones</Link></span>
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
