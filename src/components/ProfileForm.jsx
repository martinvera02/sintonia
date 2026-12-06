import { useState } from 'react';
import { rpc } from '../lib/supabase';
import { GENDERS, MODES, PROVINCES } from '../lib/constants';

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
  const [saving, setSaving] = useState(false);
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
    if (!form.gender) return setError('Indica tu género');
    if (form.mode !== 'amistad' && form.looking_for.length === 0) {
      return setError('Indica a quién te gustaría conocer para ligar');
    }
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
      <label>
        Nombre
        <input value={form.display_name} onChange={set('display_name')} minLength={2} maxLength={30} required />
      </label>

      {isNew && (
        <label>
          Fecha de nacimiento <small>(solo +18, no se puede cambiar)</small>
          <input type="date" value={form.birthdate} onChange={set('birthdate')} max={maxBirthdate} required />
        </label>
      )}

      <label>
        Provincia
        <select value={form.province} onChange={set('province')}>
          {PROVINCES.map((p) => <option key={p}>{p}</option>)}
        </select>
      </label>

      <fieldset>
        <legend>¿Qué buscas?</legend>
        <div className="chips">
          {MODES.map((m) => (
            <button type="button" key={m.value}
              className={`chip ${form.mode === m.value ? 'active' : ''}`}
              onClick={() => setForm((f) => ({ ...f, mode: m.value }))} title={m.hint}>
              {m.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>Soy</legend>
        <div className="chips">
          {GENDERS.map((g) => (
            <button type="button" key={g.value}
              className={`chip ${form.gender === g.value ? 'active' : ''}`}
              onClick={() => setForm((f) => ({ ...f, gender: g.value }))}>
              {g.label}
            </button>
          ))}
        </div>
      </fieldset>

      {form.mode !== 'amistad' && (
        <fieldset>
          <legend>Para ligar, me interesan</legend>
          <div className="chips">
            {GENDERS.map((g) => (
              <button type="button" key={g.value}
                className={`chip ${form.looking_for.includes(g.value) ? 'active' : ''}`}
                onClick={() => toggleLooking(g.value)}>
                {g.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <label>
        Instagram <small>(solo lo verá quien haga match contigo)</small>
        <div className="input-prefix">
          <span>@</span>
          <input value={form.instagram} onChange={set('instagram')} pattern="@?[A-Za-z0-9._]{1,30}" required />
        </div>
      </label>

      <label>
        Bio <small>({form.bio.length}/160)</small>
        <textarea value={form.bio} onChange={set('bio')} maxLength={160} rows={2}
          placeholder="Ej: busco gente para ir al Mad Cool" />
      </label>

      {error && <p className="error">{error}</p>}
      <button className="btn primary" disabled={saving}>{saving ? 'Guardando…' : submitLabel}</button>
    </form>
  );
}
