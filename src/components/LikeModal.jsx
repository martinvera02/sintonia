import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { rpc, supabase } from '../lib/supabase';
import Wave from './Wave';
import { Icon, Sheet, ease } from './ui';

// Hoja para conectar: dedicas una canción tuya y un mensaje corto.
// Si la otra persona ya te había elegido, se lanza la celebración del match.
export default function LikeSheet({ target, onClose, onSent }) {
  const [tracks, setTracks] = useState([]);
  const [query, setQuery] = useState('');
  const [songKey, setSongKey] = useState(null);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [matched, setMatched] = useState(null);

  useEffect(() => {
    if (!target) return;
    setQuery(''); setSongKey(null); setMessage(''); setError('');
    supabase.from('user_tracks').select('track_key,title,artist_name').order('title').limit(500)
      .then(({ data, error }) => {
        if (error) setError('No hemos podido cargar tus canciones. Puedes enviar el like sin canción.');
        setTracks(data ?? []);
      });
  }, [target]);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    const list = q ? tracks.filter((t) => `${t.title} ${t.artist_name}`.toLowerCase().includes(q)) : tracks;
    return list.slice(0, 60);
  }, [tracks, query]);

  async function send() {
    setSending(true);
    setError('');
    try {
      const isMatch = await rpc('send_like', { p_to: target.user_id, p_song_key: songKey, p_message: message });
      if (isMatch) setMatched(target);
      else onSent(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <Sheet open={!!target && !matched} onClose={onClose} label="Conectar">
        {target && (
          <div className="sheet-body">
            <h2 className="sheet-title">Dedícale una canción a {target.display_name}</h2>
            <p className="lead">Solo la escuchará si también quiere conocerte.</p>

            <input className="search" placeholder="Busca en tu música" value={query}
              onChange={(e) => setQuery(e.target.value)} aria-label="Buscar canción" />

            <ul className="track-list" role="listbox" aria-label="Tus canciones">
              {filtered.map((t) => {
                const on = songKey === t.track_key;
                return (
                  <li key={t.track_key}>
                    <button type="button" role="option" aria-selected={on} className={on ? 'on' : ''}
                      onClick={() => setSongKey(on ? null : t.track_key)}>
                      <span className="track-text"><strong>{t.title}</strong><small>{t.artist_name}</small></span>
                      <span className="track-check">{on && <Icon name="check" size={16} />}</span>
                    </button>
                  </li>
                );
              })}
              {!filtered.length && <li className="track-empty">Ninguna canción coincide con “{query}”.</li>}
            </ul>

            <textarea placeholder="Un mensaje corto, si quieres" maxLength={200} rows={2}
              value={message} onChange={(e) => setMessage(e.target.value)} aria-label="Mensaje" />

            {error && <p className="error">{error}</p>}
            <div className="sheet-actions">
              <button className="btn ghost" onClick={onClose}>Cancelar</button>
              <button className="btn primary" onClick={send} disabled={sending}>
                {sending ? 'Enviando…' : songKey ? 'Enviar canción' : 'Enviar sin canción'}
              </button>
            </div>
          </div>
        )}
      </Sheet>

      <MatchCelebration person={matched} onDone={() => { setMatched(null); onSent(true); }} />
    </>
  );
}

// El momento orquestado: las ondas pasan de contrafase a sincronizarse
export function MatchCelebration({ person, onDone }) {
  return (
    <AnimatePresence>
      {person && (
        <motion.div className="match-takeover" role="dialog" aria-modal="true" aria-label="Match"
          initial={{ clipPath: 'circle(0% at 50% 100%)' }}
          animate={{ clipPath: 'circle(150% at 50% 100%)' }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.7, ease }}>
          <motion.p className="match-kicker" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
            {person.display_name} también quiere conocerte
          </motion.p>
          <Wave score={100} settle delay={0.5} mine="#FFFFFF" amp={36} stroke={7} className="match-wave" />
          <motion.h2 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.6, duration: 0.6, ease }}>
            Estáis en sintonía
          </motion.h2>
          <motion.p className="match-sub" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2 }}>
            Ya podéis ver vuestro Instagram y retaros a adivinar canciones.
          </motion.p>
          <motion.button className="btn signal big" onClick={onDone}
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.2, duration: 0.5, ease }}>
            Ver su Instagram
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
