import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import Wave from './Wave';
import { Icon } from './ui';

// Tu enlace personal "mide tu sintonía conmigo"
export default function ShareLink() {
  const { profile } = useAuth();
  const [copied, setCopied] = useState(false);
  if (!profile?.invite_code) return null;

  const url = `${window.location.origin}/s/${profile.invite_code}`;
  const text = `¿Cuánta sintonía musical tenemos? Mídela conmigo en Sintonía:`;

  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Sintonía', text, url });
        return;
      }
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
    copy();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* el usuario puede copiarlo a mano */ }
  }

  return (
    <div className="share-link">
      <Wave score={70} mine="#FFFFFF" amp={26} stroke={4} cycles={3} className="share-wave" />
      <p>Pásaselo a quien quieras, viva donde viva. Al entrar verá vuestra sintonía y podréis conectar.</p>
      <button className="share-url" onClick={copy}>
        <span><span className="sr-only">Copiar el enlace </span>{url.replace(/^https?:\/\//, '')}</span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.b key={copied ? 'ok' : 'copy'} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
            {copied ? 'Copiado' : 'Copiar'}
          </motion.b>
        </AnimatePresence>
      </button>
      <button className="btn signal full" onClick={share}><Icon name="share" size={18} /> Compartir mi enlace</button>
    </div>
  );
}
