import { useEffect, useRef, useState } from 'react';
import { getPreviews } from '../lib/importers';
import { Icon } from './ui';

// Reproductor de 30 s (preview de Deezer)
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

  const label = state === 'playing' ? `Pausar ${title}` : `Escuchar ${title}`;

  return (
    <div className={`player ${state}`}>
      {deezerId && state !== 'error' ? (
        <button className="player-btn" onClick={toggle} disabled={state === 'loading'} aria-label={label}>
          <Icon name={state === 'playing' ? 'pause' : 'play'} size={18} />
        </button>
      ) : (
        <span className="player-btn off" aria-hidden="true"><Icon name="waves" size={18} /></span>
      )}
      <div className="player-meta">
        <strong>{title}</strong>
        <span>{state === 'error' ? 'Sin audio disponible' : artist}</span>
      </div>
      <span className="player-eq" aria-hidden="true"><i /><i /><i /></span>
    </div>
  );
}
