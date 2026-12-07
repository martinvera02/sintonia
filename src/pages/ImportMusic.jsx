import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { rpc } from '../lib/supabase';
import { importLibrary, tracksFromCsv } from '../lib/importers';
import { pendingInvite } from '../lib/invite';
import Wave from '../components/Wave';
import { Logo, Screen, ease, spring } from '../components/ui';

const SOURCES = [
  {
    id: 'csv', label: 'Spotify',
    hint: 'Exporta una playlist tuya como CSV en exportify.app o tunemymusic.com y súbela aquí.',
  },
  {
    id: 'deezer', label: 'Deezer',
    hint: 'Pega el enlace de una playlist pública tuya, por ejemplo tus favoritos.',
  },
  {
    id: 'lastfm', label: 'Last.fm',
    hint: 'Usa lo que escuchas de verdad durante el último año. Tu perfil tiene que ser público.',
  },
// Last.fm solo aparece cuando el servidor tiene su clave (LASTFM_API_KEY + VITE_LASTFM_ENABLED=true)
].filter((s) => s.id !== 'lastfm' || import.meta.env.VITE_LASTFM_ENABLED === 'true');

export default function ImportMusic({ firstTime = false }) {
  const { refreshProfile, signOut } = useAuth();
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [source, setSource] = useState('csv');
  const [value, setValue] = useState('');
  const [csv, setCsv] = useState(null); // { name, tracks }
  const [dragging, setDragging] = useState(false);
  const [library, setLibrary] = useState(null);
  const [step, setStep] = useState('input'); // input | loading | review | saving
  const [error, setError] = useState('');

  async function readFile(file) {
    setError('');
    if (!file) return;
    try {
      setCsv({ name: file.name, tracks: tracksFromCsv(await file.text()) });
    } catch (err) {
      setError(err.message);
      setCsv(null);
    }
  }

  async function analyze(e) {
    e.preventDefault();
    setError('');
    setStep('loading');
    try {
      const payload = source === 'csv' ? { source, tracks: csv.tracks } : { source, value };
      setLibrary(await importLibrary(payload));
      setStep('review');
    } catch (err) {
      setError(err.message);
      setStep('input');
    }
  }

  async function save() {
    setStep('saving');
    try {
      await rpc('replace_library', { p_source: source, p_artists: library.artists, p_tracks: library.tracks });
      await refreshProfile();
      const invite = pendingInvite();
      navigate(invite ? `/s/${invite}` : '/');
    } catch (err) {
      setError(err.message);
      setStep('review');
    }
  }

  const current = SOURCES.find((s) => s.id === source);
  const withAudio = library?.tracks.filter((t) => t.deezer_id).length ?? 0;
  const canSubmit = source === 'csv' ? !!csv : value.trim().length > 1;

  const body = (
    <Screen className="narrow">
      <h1 className="title">{firstTime ? 'Tu música' : 'Actualizar mi música'}</h1>
      <p className="lead">Con ella medimos tu sintonía. Nadie ve tu lista entera, solo los artistas que compartís.</p>

      <AnimatePresence mode="wait">
        {step === 'loading' && (
          <motion.div key="loading" className="analyzing"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Wave score={60} mine="var(--onda)" theirs="var(--senal-deep)" />
            <p>Escuchando tu música…</p>
            <small>Buscamos cada canción para el juego. Puede tardar unos segundos.</small>
          </motion.div>
        )}

        {(step === 'review' || step === 'saving') && (
          <motion.div key="review" className="review"
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease }}>
            <div className="review-stats">
              <div><strong>{library.artists.length}</strong><span>artistas</span></div>
              <div><strong>{library.tracks.length}</strong><span>canciones</span></div>
              <div><strong>{withAudio}</strong><span>con audio para el juego</span></div>
            </div>
            <p className="print-cloud small">
              {library.artists.slice(0, 16).map((a, i) => (
                <motion.span key={a.key} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 + i * 0.04 }}>
                  {a.name}
                </motion.span>
              ))}
            </p>
            {error && <p className="error">{error}</p>}
            <div className="sheet-actions">
              <button className="btn ghost" onClick={() => setStep('input')} disabled={step === 'saving'}>Probar otra</button>
              <button className="btn primary big" onClick={save} disabled={step === 'saving'}>
                {step === 'saving' ? 'Guardando…' : 'Guardar mi música'}
              </button>
            </div>
          </motion.div>
        )}

        {step === 'input' && (
          <motion.form key="input" className="form" onSubmit={analyze}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="segmented" role="tablist" aria-label="Origen de tu música">
              {SOURCES.map((s) => (
                <button type="button" role="tab" aria-selected={source === s.id} key={s.id}
                  className={source === s.id ? 'on' : ''}
                  onClick={() => { setSource(s.id); setValue(''); setError(''); }}>
                  {source === s.id && <motion.span layoutId="seg-source" className="seg-pill" transition={spring} />}
                  <span className="seg-text">{s.label}</span>
                </button>
              ))}
            </div>
            <p className="fine">{current.hint}</p>

            {source === 'csv' && (
              <div
                className={`drop ${dragging ? 'over' : ''} ${csv ? 'filled' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); readFile(e.dataTransfer.files?.[0]); }}
                onClick={() => fileRef.current?.click()}
                role="button" tabIndex={0}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileRef.current?.click()}
              >
                <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => readFile(e.target.files?.[0])} />
                {csv ? (
                  <>
                    <strong>{csv.name}</strong>
                    <span>{csv.tracks.length} canciones leídas. Toca para cambiar de archivo.</span>
                  </>
                ) : (
                  <>
                    <strong>Suelta aquí tu CSV</strong>
                    <span>o toca para elegirlo</span>
                  </>
                )}
              </div>
            )}
            {source === 'deezer' && (
              <label className="field">
                <span>Enlace de la playlist</span>
                <input placeholder="https://www.deezer.com/es/playlist/…" value={value} onChange={(e) => setValue(e.target.value)} />
              </label>
            )}
            {source === 'lastfm' && (
              <label className="field">
                <span>Usuario de Last.fm</span>
                <input placeholder="tu_usuario" value={value} onChange={(e) => setValue(e.target.value)} autoCapitalize="none" />
              </label>
            )}

            {error && <p className="error">{error}</p>}
            <button className="btn primary big" disabled={!canSubmit}>Analizar mi música</button>
          </motion.form>
        )}
      </AnimatePresence>

      {firstTime && <button className="btn text" onClick={signOut}>Cerrar sesión</button>}
    </Screen>
  );

  if (!firstTime) return body;

  return (
    <div className="solo">
      <header className="solo-top">
        <Logo />
        <span className="step-meter" aria-label="Paso 2 de 2"><i className="on" /><i className="on" /></span>
      </header>
      {body}
    </div>
  );
}
