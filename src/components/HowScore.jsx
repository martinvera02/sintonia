import { useState } from 'react';
import { Sheet } from './ui';

// Botón discreto junto al porcentaje + hoja que explica qué significa
export default function HowScore({ score, name }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="how-score" onClick={() => setOpen(true)}>¿Cómo se calcula?</button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Cómo se calcula la sintonía">
        <div className="sheet-body how-sheet">
          <h2 className="sheet-title">Qué significa tu {score} %</h2>
          <p className="lead">
            {name ? `${name} y tú tenéis` : 'Tenéis'} más sintonía que el {score} % de las parejas que comparten algo de música.
          </p>
          <dl className="how-list">
            <dt>Lo que escucháis</dt>
            <dd>Comparamos vuestros artistas, pesando más los que más escucha cada uno, y las canciones exactas que tenéis los dos.</dd>
            <dt>Lo raro cuenta más</dt>
            <dd>Coincidir en un artista que escucha poca gente de tu provincia vale mucho más que coincidir en el que suena en todas partes.</dd>
            <dt>Comparado con los demás</dt>
            <dd>Cada día calculamos la sintonía de muchas parejas y vemos dónde queda la vuestra. Mientras haya poca gente, verás el cálculo directo.</dd>
          </dl>
          <p className="how-note">El orden de tu lista no cambia: siempre va primero quien más se parece a ti.</p>
          <div className="sheet-actions"><button className="btn primary" onClick={() => setOpen(false)}>Entendido</button></div>
        </div>
      </Sheet>
    </>
  );
}
