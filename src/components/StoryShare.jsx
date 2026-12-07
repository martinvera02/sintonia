import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { renderMatchStory, renderPrintStory } from '../lib/storyCard';
import { Icon, Sheet, Spinner } from './ui';

/**
 * Botón + hoja de vista previa para compartir una tarjeta en historias.
 * kind="match" → props: score, shared, otherName
 * kind="print" → props: artists [{name, weight}]
 */
export default function StoryShare({ kind = 'match', score, shared, otherName, artists, label, className = 'btn ghost on-dark' }) {
  const { profile } = useAuth();
  const [open, setOpen] = useState(false);
  const [withName, setWithName] = useState(false);
  const [blob, setBlob] = useState(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const inviteUrl = `${window.location.origin}/s/${profile?.invite_code ?? ''}`;
  // Claves estables para no regenerar la imagen en cada render del padre
  const sharedKey = (shared ?? []).join('|');
  const artistsKey = (artists ?? []).map((a) => `${a.name}:${a.weight}`).join('|');

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setBlob(null);
    setError('');
    const job = kind === 'print'
      ? renderPrintStory({ artists, province: profile.province, inviteUrl })
      : renderMatchStory({ score, shared, province: profile.province, otherName, withName, inviteUrl });
    job.then((b) => { if (alive) setBlob(b); }).catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, withName, kind, score, sharedKey, otherName, artistsKey, profile?.province, inviteUrl]);

  useEffect(() => {
    if (!blob) return undefined;
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);

  const fileName = kind === 'print' ? 'sintonia-mi-huella.png' : `sintonia-${score}.png`;

  async function share() {
    if (!blob) return;
    setBusy(true);
    try {
      const file = new File([blob], fileName, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: `Mide tu sintonía conmigo: ${inviteUrl}` });
      } else {
        download();
      }
    } catch (e) {
      if (e?.name !== 'AbortError') setError('No se ha podido compartir. Descárgala y súbela a tus historias.');
    } finally {
      setBusy(false);
    }
  }

  function download() {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
  }

  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        <Icon name="share" size={18} /> {label ?? 'Compartir en historias'}
      </button>

      <Sheet open={open} onClose={() => !busy && setOpen(false)} label="Compartir en historias">
        <div className="sheet-body story-sheet">
          <h2 className="sheet-title">{kind === 'print' ? 'Tu huella sonora' : 'Comparte tu sintonía'}</h2>
          <div className="story-preview">
            {url && blob ? <img src={url} alt="Vista previa de la tarjeta" /> : <Spinner label="Creando la imagen" />}
          </div>

          {kind === 'match' && otherName && (
            <label className="check">
              <input type="checkbox" checked={withName} onChange={(e) => setWithName(e.target.checked)} />
              <span>Mostrar el nombre de {otherName}. Pídele permiso antes: aparecerá en tus historias.</span>
            </label>
          )}

          <p className="fine">Lleva tu enlace personal: quien lo abra verá vuestra sintonía.</p>
          {error && <p className="error" role="alert">{error}</p>}

          <div className="sheet-actions">
            <button type="button" className="btn ghost" onClick={download} disabled={!blob}>Descargar</button>
            <button type="button" className="btn primary" onClick={share} disabled={!blob || busy}>
              {busy ? 'Abriendo…' : 'Compartir'}
            </button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
