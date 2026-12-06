import { useEffect, useMemo, useState } from 'react';
import { rpc, supabase } from '../lib/supabase';

// Antes de conectar, eliges una canción tuya para dedicarle y un mensaje corto
export default function LikeModal({ target, onClose, onSent }) {
  const [tracks, setTracks] = useState([]);
  const [query, setQuery] = useState('');
  const [songKey, setSongKey] = useState(null);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [matched, setMatched] = useState(false);

  useEffect(() => {
    supabase.from('user_tracks').select('track_key,title,artist_name,deezer_id').order('title').limit(500)
      .then(({ data }) => setTracks(data ?? []));
  }, []);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    const list = q
      ? tracks.filter((t) => `${t.title} ${t.artist_name}`.toLowerCase().includes(q))
      : tracks;
    return list.slice(0, 50);
  }, [tracks, query]);

  async function send() {
    setSending(true);
    setError('');
    try {
      const isMatch = await rpc('send_like', { p_to: target.user_id, p_song_key: songKey, p_message: message });
      if (isMatch) setMatched(true);
      else onSent(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  }

  if (matched) {
    return (
      <div className="modal-backdrop" onClick={() => onSent(true)}>
        <div className="modal center" onClick={(e) => e.stopPropagation()}>
          <div className="big-emoji">🎉</div>
          <h2>¡Es un match!</h2>
          <p>{target.display_name} también quería conocerte. Ya podéis ver vuestro Instagram y retaros a adivinar canciones.</p>
          <button className="btn primary" onClick={() => onSent(true)}>Ver mis matches</button>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Conectar con {target.display_name}</h2>
        <p className="muted">Dedícale una canción tuya. Solo la verá si también quiere conocerte.</p>

        <input placeholder="Buscar en tus canciones…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <ul className="track-picker">
          {filtered.map((t) => (
            <li key={t.track_key}>
              <button type="button" className={songKey === t.track_key ? 'active' : ''}
                onClick={() => setSongKey(songKey === t.track_key ? null : t.track_key)}>
                <strong>{t.title}</strong> <span>{t.artist_name}</span>
              </button>
            </li>
          ))}
          {!filtered.length && <li className="muted">No hay canciones que coincidan</li>}
        </ul>

        <textarea placeholder="Un mensaje corto (opcional)" maxLength={200} rows={2}
          value={message} onChange={(e) => setMessage(e.target.value)} />

        {error && <p className="error">{error}</p>}
        <div className="row">
          <button className="btn ghost" onClick={onClose}>Cancelar</button>
          <button className="btn primary" onClick={send} disabled={sending}>
            {sending ? 'Enviando…' : 'Quiero conocerle'}
          </button>
        </div>
      </div>
    </div>
  );
}
