import { useState } from 'react';
import { motion } from 'framer-motion';

export const MIN_PASSWORD = 8;

// Puntuación sencilla 0–4: longitud y variedad de caracteres
export function passwordScore(pw = '') {
  if (pw.length < MIN_PASSWORD) return 0;
  let s = 1;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  else if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) s += 0.5;
  return Math.min(4, Math.floor(s));
}

const LABELS = ['Demasiado corta', 'Floja', 'Aceptable', 'Buena', 'Muy buena'];

export default function PasswordField({ label = 'Contraseña', value, onChange, meter = false, autoComplete = 'current-password', ...rest }) {
  const [visible, setVisible] = useState(false);
  const score = passwordScore(value);

  return (
    <label className="field">
      <span>{label}</span>
      <div className="input-suffix">
        <input type={visible ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete} minLength={meter ? MIN_PASSWORD : undefined} required {...rest} />
        <button type="button" className="reveal" onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={visible}>
          {visible ? 'Ocultar' : 'Ver'}
        </button>
      </div>
      {meter && value.length > 0 && (
        <div className="meter" aria-live="polite">
          <div className="meter-track">
            {[1, 2, 3, 4].map((i) => (
              <motion.i key={i} className={i <= score ? `lvl-${score}` : ''}
                animate={{ scaleY: i <= score ? 1 : 0.6 }} transition={{ duration: 0.2 }} />
            ))}
          </div>
          <small>{value.length < MIN_PASSWORD ? `Mínimo ${MIN_PASSWORD} caracteres` : LABELS[score]}</small>
        </div>
      )}
    </label>
  );
}
