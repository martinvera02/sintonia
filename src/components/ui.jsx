import { useEffect, useState } from 'react';
import { AnimatePresence, animate, motion, useReducedMotion } from 'framer-motion';

// Curvas compartidas: todo en Sintonía se mueve con la misma "física"
export const ease = [0.16, 1, 0.3, 1];
export const spring = { type: 'spring', stiffness: 420, damping: 34 };

export function Logo({ onDark = false }) {
  return (
    <span className={`logo ${onDark ? 'on-dark' : ''}`}>
      <svg viewBox="0 0 32 20" aria-hidden="true">
        <path d="M2 10c3-7 5-7 7 0s4 7 7 0 4-7 7 0 4 7 7 0" fill="none" strokeWidth="3" strokeLinecap="round" />
      </svg>
      sintonía
    </span>
  );
}

// Número que cuenta hacia arriba al aparecer
export function CountUp({ value, duration = 1.4, delay = 0, suffix = '' }) {
  const reduce = useReducedMotion();
  const [n, setN] = useState(reduce ? value : 0);
  useEffect(() => {
    if (reduce) { setN(value); return undefined; }
    const c = animate(0, value, { duration, delay, ease, onUpdate: (v) => setN(Math.round(v)) });
    return () => c.stop();
  }, [value, duration, delay, reduce]);
  return <>{n}{suffix}</>;
}

// Hoja inferior (móvil) / diálogo centrado (escritorio)
export function Sheet({ open, onClose, children, label, tone = 'paper' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="sheet-backdrop" onClick={onClose}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
          <motion.div
            className={`sheet tone-${tone}`}
            role="dialog" aria-modal="true" aria-label={label}
            onClick={(e) => e.stopPropagation()}
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
          >
            <span className="sheet-grip" aria-hidden="true" />
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// Transición de entrada de cada pantalla
export function Screen({ children, className = '' }) {
  return (
    <motion.div className={`screen ${className}`}
      initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.38, ease }}>
      {children}
    </motion.div>
  );
}

export function Spinner({ label = 'Cargando' }) {
  return (
    <div className="spinner" role="status" aria-label={label}>
      <span /><span /><span /><span />
    </div>
  );
}

export function Initial({ name = '?', size = 44 }) {
  return (
    <span className="initial" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

const ICONS = {
  waves: 'M3 12c2-5 4-5 6 0s4 5 6 0 4-5 6 0',
  spark: 'M14 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM20 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9c0-3.9 3.1-7 7-7s7 3.1 7 7',
  play: 'M8 5v14l11-7z',
  pause: 'M7 5h3v14H7zM14 5h3v14h-3z',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5 10 17l9-10',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  share: 'M12 15V3m0 0L8 7m4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7',
  insta: 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm5.5-1.5h.01',
  back: 'M15 6l-6 6 6 6',
};

export function Icon({ name, size = 22 }) {
  const filled = name === 'play' || name === 'pause';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"
      fill={filled ? 'currentColor' : 'none'} stroke={filled ? 'none' : 'currentColor'}
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  );
}

// Estado de error con reintento, para pantallas que cargan datos
export function LoadError({ message, onRetry }) {
  return (
    <div className="load-error" role="alert">
      <svg viewBox="0 0 120 40" aria-hidden="true">
        <path d="M2 20c8-14 12-14 20 0s12 14 20 0" fill="none" strokeWidth="4" strokeLinecap="round" />
        <path d="M78 20c8-14 12-14 20 0s12 14 20 0" fill="none" strokeWidth="4" strokeLinecap="round" />
      </svg>
      <p>{message}</p>
      {onRetry && <button className="btn primary" onClick={onRetry}>Reintentar</button>}
    </div>
  );
}
