import { useState } from 'react';
import { motion } from 'framer-motion';
import { rpc } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Sheet, ease } from './ui';

// Provincia / toda España. España es voluntario y recíproco: hay que aparecer para ver.
export default function ScopeSwitch({ scope, onChange }) {
  const { profile, refreshProfile } = useAuth();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const options = [['provincia', profile.province], ['espana', 'Toda España']];

  function pick(next) {
    if (next === scope) return;
    if (next === 'espana' && !profile.national) { setError(''); setAsking(true); return; }
    onChange(next);
  }

  async function activate() {
    setBusy(true);
    setError('');
    try {
      await rpc('set_national', { p_on: true });
      await refreshProfile();
      setAsking(false);
      onChange('espana');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="scope-switch" role="group" aria-label="Dónde buscar">
        {options.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={scope === value} onClick={() => pick(value)}>
            {scope === value && <motion.span layoutId="scope-pill" className="scope-pill" transition={{ duration: 0.35, ease }} />}
            <span className="scope-label">{label}</span>
          </button>
        ))}
      </div>

      <Sheet open={asking} onClose={() => setAsking(false)} label="Buscar en toda España">
        <div className="sheet-body">
          <h2 className="sheet-title">Busca tu sintonía en toda España</h2>
          <p className="lead">
            Para ver a gente de otras provincias, tú también aparecerás en su ranking.
            Solo te verá quien lo haya activado, igual que tú.
          </p>
          <p className="fine">Tu Instagram sigue oculto hasta que haya match. Puedes desactivarlo cuando quieras.</p>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="sheet-actions">
            <button className="btn ghost" onClick={() => setAsking(false)}>Ahora no</button>
            <button className="btn primary" onClick={activate} disabled={busy}>{busy ? 'Activando…' : 'Aparecer en toda España'}</button>
          </div>
        </div>
      </Sheet>
    </>
  );
}

export function LeaveNational({ onLeft }) {
  const { refreshProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  async function leave() {
    setBusy(true);
    try {
      await rpc('set_national', { p_on: false });
      await refreshProfile();
      onLeft();
    } finally {
      setBusy(false);
    }
  }
  return (
    <button className="btn text leave-national" onClick={leave} disabled={busy}>
      {busy ? 'Saliendo…' : 'Dejar de aparecer en toda España'}
    </button>
  );
}
