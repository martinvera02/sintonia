import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { rpc } from '../lib/supabase';
import { importLibrary, tracksFromCsv } from '../lib/importers';

const SOURCES = [
  { id: 'lastfm', label: 'Last.fm', hint: 'Lo más fiel: usa lo que escuchas de verdad. Si tienes Spotify, conéctalo a Last.fm y en unas semanas tendrás historial.' },
  { id: 'deezer', label: 'Deezer', hint: 'Pega el enlace de una playlist pública tuya (tus favoritos, por ejemplo).' },
  { id: 'csv', label: 'Spotify / otros', hint: 'Exporta tu playlist en exportify.app o tunemymusic.com como CSV y súbela aquí.' },
];

export default function ImportMusic({ firstTime = false }) {
  const { refreshProfile, signOut } = useAuth();
  const navigate = useNavigate();
  const [source, setSource] = useState('lastfm');
  const [value, setValue] = useState('');
  const [csvTracks, setCsvTracks] = useState(null);
  const [library, setLibrary] = useState(null);
  const [step, setStep] = useState('input'); // input | loading | review | saving
  const [error, setError] = useState('');

  async function onFile(e) {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const tracks = tracksFromCsv(await file.text());
      setCsvTracks(tracks);
    } catch (err) {
      setError(err.message);
      setCsvTracks(null);
    }
  }

  async function analyze(e) {
    e.preventDefault();
    setError('');
    setStep('loading');
    try {
      const payload = source === 'csv' ? { source, tracks: csvTracks } : { source, value };
      const lib = await importLibrary(payload);
      setLibrary(lib);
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
      navigate('/');
    } catch (err) {
      setError(err.message);
      setStep('review');
    }
  }

  const current = SOURCES.find((s) => s.id === source);
  const withAudio = library?.tracks.filter((t) => t.deezer_id).length ?? 0;

  return (
    <div className="page narrow">
      <h1>{firstTime ? 'Conecta tu música' : 'Actualizar mi música'}</h1>
      {firstTime && <p className="muted">Paso 2 de 2 · Con esto calculamos tu compatibilidad.</p>}

      {step === 'review' || step === 'saving' ? (
        <div className="card">
          <h2>Esto es lo que hemos encontrado</h2>
          <p><strong>{library.artists.length}</strong> artistas · <strong>{library.tracks.length}</strong> canciones · {withAudio} con audio para el juego</p>
          <div className="chips static">
            {library.artists.slice(0, 15).map((a) => <span className="chip" key={a.key}>{a.name}</span>)}
          </div>
          {error && <p className="error">{error}</p>}
          <div className="row">
            <button className="btn ghost" onClick={() => setStep('input')} disabled={step === 'saving'}>Volver</button>
            <button className="btn primary" onClick={save} disabled={step === 'saving'}>
              {step === 'saving' ? 'Guardando…' : 'Es mi música, guardar'}
            </button>
          </div>
        </div>
      ) : (
        <form className="card form" onSubmit={analyze}>
          <div className="tabs">
            {SOURCES.map((s) => (
              <button type="button" key={s.id} className={source === s.id ? 'active' : ''}
                onClick={() => { setSource(s.id); setValue(''); setError(''); }}>
                {s.label}
              </button>
            ))}
          </div>
          <p className="muted">{current.hint}</p>

          {source === 'lastfm' && (
            <input placeholder="Tu usuario de Last.fm" value={value} onChange={(e) => setValue(e.target.value)} required />
          )}
          {source === 'deezer' && (
            <input placeholder="https://www.deezer.com/es/playlist/…" value={value} onChange={(e) => setValue(e.target.value)} required />
          )}
          {source === 'csv' && (
            <>
              <input type="file" accept=".csv,text/csv" onChange={onFile} />
              {csvTracks && <small className="muted">{csvTracks.length} canciones leídas del archivo</small>}
            </>
          )}

          {error && <p className="error">{error}</p>}
          <button className="btn primary" disabled={step === 'loading' || (source === 'csv' && !csvTracks)}>
            {step === 'loading' ? 'Analizando tu música… (puede tardar unos segundos)' : 'Analizar'}
          </button>
        </form>
      )}

      {firstTime && <button className="btn link" onClick={signOut}>Cerrar sesión</button>}
    </div>
  );
}
