import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { rpc } from '../lib/supabase';
import { GENDERS, MODES, PROVINCES } from '../lib/constants';
import { ease, spring } from './ui';
import { SensitiveCheck, TermsCheck } from './Consent';

// Control segmentado con indicador que se desliza
function Segmented({ name, options, value, onChange, multi = false }) {
  const isOn = (v) => (multi ? value.includes(v) : value === v);
  return (
    <div className={`segmented ${multi ? 'multi' : ''}`} role={multi ? 'group' : 'radiogroup'} aria-label={name}>
      {options.map((o) => (
        <button type="button" key={o.value}
          role={multi ? 'checkbox' : 'radio'} aria-checked={isOn(o.value)}
          className={isOn(o.value) ? 'on' : ''}
          onClick={() => onChange(o.value)}>
          {isOn(o.value) && !multi && <motion.span layoutId={`seg-${name}`} className="seg-pill" transition={spring} />}
          <span className="seg-text">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

// Formulario compartido por el onboarding y la edición de perfil
export default function ProfileForm({ initial = {}, initialInstagram = '', isNew, submitLabel, onSaved }) {
  const [form, setForm] = useState({
    display_name: initial.display_name ?? '',
    birthdate: initial.birthdate ?? '',
    province: initial.province ?? 'Madrid',
    mode: initial.mode ?? 'ambos',
    gender: initial.gender ?? '',
    looking_for: initial.looking_for ?? [],
    bio: initial.bio ?? '',
    instagram: initialInstagram,
  });
  const [terms, setTerms] = useState(false);
  const [sensitive, setSensitive] = useState(false);
  const [saving, setSaving] = useState(false);
  // El consentimiento para datos sensibles solo se pide si aún no lo dio
  const needsSensitive = form.mode !== 'amistad' && !initial.sensitive_consent_at;
  const [error, setError] = useState('');

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const toggleLooking = (g) =>
    setForm((f) => ({
      ...f,
      looking_for: f.looking_for.includes(g) ? f.looking_for.filter((x) => x !== g) : [...f.looking_for, g],
    }));

  const maxBirthdate = (() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 18);
    return d.toISOString().slice(0, 10);
  })();

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!form.gender) return setError('Elige cómo te identificas.');
    if (form.mode !== 'amistad' && form.looking_for.length === 0) {
      return setError('Elige a quién te gustaría conocer para ligar.');
    }
    if (needsSensitive && !sensitive) {
      return setError('Para ligar necesitamos tu consentimiento expreso (la casilla de arriba). Si no, elige Amistad.');
    }
    if (isNew && !terms) return setError('Tienes que aceptar las condiciones y la política de privacidad.');
    setSaving(true);
    try {
      await rpc('save_profile', {
        p_display_name: form.display_name,
        p_birthdate: form.birthdate,
        p_province: form.province,
        p_mode: form.mode,
        p_gender: form.gender,
        p_looking_for: form.mode === 'amistad' ? [] : form.looking_for,
        p_bio: form.bio,
        p_instagram: form.instagram,
        p_accept_terms: isNew ? terms : false,
        p_sensitive_consent: sensitive,
      });
      await onSaved?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <label className="field">
        <span>Nombre</span>
        <input value={form.display_name} onChange={set('display_name')} minLength={2} maxLength={30} required autoComplete="given-name" />
      </label>

      <div className="field-row">
        {isNew && (
          <label className="field">
            <span>Nacimiento</span>
            <input type="date" value={form.birthdate} onChange={set('birthdate')} max={maxBirthdate} required />
          </label>
        )}
        <label className="field">
          <span>Provincia</span>
          <select value={form.province} onChange={set('province')}>
            {PROVINCES.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
      </div>

      <div className="field">
        <span>Qué buscas</span>
        <Segmented name="mode" options={MODES} value={form.mode}
          onChange={(v) => setForm((f) => ({ ...f, mode: v }))} />
        <small>{MODES.find((m) => m.value === form.mode)?.hint}</small>
      </div>

      <div className="field">
        <span>Te identificas como</span>
        <Segmented name="gender" options={GENDERS} value={form.gender}
          onChange={(v) => setForm((f) => ({ ...f, gender: v }))} />
      </div>

      <AnimatePresence initial={false}>
        {form.mode !== 'amistad' && (
          <motion.div className="field" key="looking"
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease }} style={{ overflow: 'hidden' }}>
            <span>Para ligar, te interesan</span>
            <Segmented name="looking" multi options={GENDERS} value={form.looking_for} onChange={toggleLooking} />
            {needsSensitive && <SensitiveCheck checked={sensitive} onChange={setSensitive} />}
          </motion.div>
        )}
      </AnimatePresence>

      <label className="field">
        <span>Instagram</span>
        <div className="input-prefix">
          <b>@</b>
          <input value={form.instagram} onChange={set('instagram')} pattern="@?[A-Za-z0-9._]{1,30}" required
            placeholder="tu_usuario" autoCapitalize="none" />
        </div>
        <small>Solo lo verá quien haga match contigo.</small>
      </label>

      <label className="field">
        <span>Una línea sobre ti <em>{form.bio.length}/160</em></span>
        <textarea value={form.bio} onChange={set('bio')} maxLength={160} rows={2}
          placeholder="Busco gente para ir al Mad Cool" />
      </label>

      {isNew && <TermsCheck checked={terms} onChange={setTerms} />}

      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary big" disabled={saving}>{saving ? 'Guardando…' : submitLabel}</button>
    </form>
  );
}
