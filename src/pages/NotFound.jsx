import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Wave from '../components/Wave';
import { Logo } from '../components/ui';

// Dirección que no existe: dos ondas que no terminan de cuadrar
export default function NotFound({ standalone = false }) {
  useEffect(() => {
    const prev = document.title;
    document.title = 'Página no encontrada | Sintonía';
    return () => { document.title = prev; };
  }, []);

  return (
    <div className={`not-found ${standalone ? 'standalone' : ''}`}>
      {standalone && <Link to="/" className="nf-logo" aria-label="Ir a Sintonía"><Logo /></Link>}
      <Wave score={18} mine="var(--onda)" theirs="var(--senal-deep)" className="nf-wave" />
      <p className="nf-code">404</p>
      <h1 className="title">Esta página no está en sintonía</h1>
      <p className="lead">La dirección no existe o ha cambiado. Desde el inicio encuentras todo lo demás.</p>
      <Link className="btn primary big" to="/">Volver al inicio</Link>
    </div>
  );
}
