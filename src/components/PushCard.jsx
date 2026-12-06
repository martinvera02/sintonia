import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { disablePush, enablePush, pushStatus } from '../lib/push';
import { Icon, ease } from './ui';

const DISMISS_KEY = 'sintonia:push-dismissed';

/**
 * variant="card"   → tarjeta destacada para invitar a activar avisos (se puede descartar)
 * variant="row"    → fila de ajustes en el perfil con interruptor
 */
export default function PushCard({ variant = 'card' }) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; }
  });

  useEffect(() => {
    pushStatus().then(setStatus).catch(() => setStatus('unsupported'));
  }, []);

  async function turnOn() {
    setBusy(true);
    setError('');
    try {
      await enablePush();
      setStatus('on');
    } catch (err) {
      setError(err.message);
      setStatus(await pushStatus().catch(() => 'off'));
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      await disablePush();
      setStatus('off');
    } finally {
      setBusy(false);
    }
  }

  const dismiss = () => {
    setDismissed(true);
    try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* sin almacenamiento */ }
  };

  if (!status || status === 'unsupported') return null;

  if (variant === 'row') {
    return (
      <div className="account-row">
        <div>
          <strong>Avisos</strong>
          <small>
            {status === 'on' && 'Te avisamos de matches, canciones y retos'}
            {status === 'off' && 'Desactivados'}
            {status === 'denied' && 'Bloqueados en los ajustes del navegador'}
            {status === 'ios-install' && 'Instala Sintonía en tu pantalla de inicio para activarlos'}
          </small>
          {error && <small className="error">{error}</small>}
        </div>
        {status === 'on' && <button className="btn ghost" onClick={turnOff} disabled={busy}>Desactivar</button>}
        {status === 'off' && <button className="btn primary" onClick={turnOn} disabled={busy}>{busy ? 'Activando…' : 'Activar'}</button>}
      </div>
    );
  }

  const show = !dismissed && (status === 'off' || status === 'ios-install');

  return (
    <AnimatePresence>
      {show && (
        <motion.aside className="push-card" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, height: 0, marginBottom: 0, paddingTop: 0, paddingBottom: 0 }} transition={{ duration: 0.35, ease }}>
          <button className="push-close" onClick={dismiss} aria-label="No mostrar más"><Icon name="close" size={18} /></button>
          {status === 'ios-install' ? (
            <>
              <strong>No te pierdas ningún match</strong>
              <p>En iPhone, los avisos solo funcionan con Sintonía instalada: toca <b>Compartir</b> y luego <b>Añadir a pantalla de inicio</b>. Ábrela desde ahí y actívalos.</p>
            </>
          ) : (
            <>
              <strong>No te pierdas ningún match</strong>
              <p>Te avisamos cuando alguien te dedique una canción, hagáis match o te reten a una partida. Nada más.</p>
              {error && <p className="error">{error}</p>}
              <button className="btn signal" onClick={turnOn} disabled={busy}>{busy ? 'Activando…' : 'Activar avisos'}</button>
            </>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
