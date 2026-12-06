import { useEffect, useRef, useState } from 'react';
import { getPreviews } from '../lib/importers';

// Botón para escuchar 30 s de una canción (preview de Deezer)
export default function SongPreview({ deezerId, title, artist }) {
  const audioRef = useRef(null);
  const [state, setState] = useState('idle'); // idle | loading | playing | error

  useEffect(() => () => audioRef.current?.pause(), []);

  async function toggle() {
    if (state === 'playing') {
      audioRef.current?.pause();
      setState('idle');
      return;
    }
    try {
      setState('loading');
      if (!audioRef.current) {
        const previews = await getPreviews([deezerId]);
        const url = previews[deezerId];
        if (!url) throw new Error('sin preview');
        audioRef.current = new Audio(url);
        audioRef.current.onended = () => setState('idle');
      }
      await audioRef.current.play();
      setState('playing');
    } catch {
      setState('error');
    }
  }

  return (
    <div className="song">
      {deezerId ? (
        <button className="song-play" onClick={toggle} disabled={state === 'loading' || state === 'error'}>
          {state === 'playing' ? '⏸' : state === 'loading' ? '…' : state === 'error' ? '✕' : '▶'}
        </button>
      ) : (
        <span className="song-play muted">♪</span>
      )}
      <div className="song-meta">
        <strong>{title}</strong>
        <span>{artist}</span>
      </div>
    </div>
  );
}
