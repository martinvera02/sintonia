import { useEffect, useState } from 'react';
import { rpc } from '../lib/supabase';
import SongPreview from './SongPreview';
import { LoadError, Sheet, Spinner } from './ui';

// Canciones de tu match que tú no tienes, con preview de 30 s
export default function DiscoverSheet({ person, onClose }) {
  const [songs, setSongs] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!person) return undefined;
    let alive = true;
    setSongs(null);
    setError('');
    rpc('discover_from_match', { p_other: person.user_id })
      .then((rows) => alive && setSongs(rows))
      .catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [person, attempt]);

  const shared = songs?.filter((s) => s.reason === 'shared') ?? [];
  const theirs = songs?.filter((s) => s.reason !== 'shared') ?? [];
  const name = person?.display_name;

  return (
    <Sheet open={!!person} onClose={onClose} label={name ? `Música de ${name}` : 'Música'}>
      <div className="sheet-body discover">
        <h2 className="sheet-title">Lo que {name} te puede descubrir</h2>
        {error && <LoadError message={error} onRetry={() => setAttempt((n) => n + 1)} />}
        {!error && !songs && <Spinner label="Buscando canciones" />}
        {songs && !songs.length && (
          <p className="lead">Ya tienes todo lo que escucha {name}. Esto sí que es sintonía.</p>
        )}
        {shared.length > 0 && (
          <section>
            <h3 className="discover-h">De artistas que ya escuchas</h3>
            <ul className="discover-list">
              {shared.map((s) => (
                <li key={`${s.title}|${s.artist_name}`}>
                  <SongPreview deezerId={s.deezer_id} title={s.title} artist={s.artist_name} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {theirs.length > 0 && (
          <section>
            <h3 className="discover-h">Algo nuevo para ti</h3>
            <ul className="discover-list">
              {theirs.map((s) => (
                <li key={`${s.title}|${s.artist_name}`}>
                  <SongPreview deezerId={s.deezer_id} title={s.title} artist={s.artist_name} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Sheet>
  );
}
