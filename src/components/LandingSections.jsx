import { Link } from 'react-router-dom';
import AppPreview from './AppPreview';
import { LEGAL } from '../lib/legal';

const STEPS = [
  { title: 'Sube tu música', body: 'Una playlist pública de Deezer o el CSV de tu playlist de Spotify (con Exportify o TuneMyMusic). Tarda un minuto.' },
  { title: 'Mide tu sintonía', body: 'Comparamos lo que escuchas con la gente de tu provincia. Coincidir en lo raro cuenta más que en lo que suena en todas partes.' },
  { title: 'Conectad si os apetece', body: 'Le dedicas una canción. Si te la devuelve, os pasáis el Instagram y podéis retaros a adivinar canciones.' },
];

const SAFETY = [
  { title: 'Solo mayores de 18', body: 'Confirmas tu edad al registrarte y tu fecha de nacimiento al crear el perfil. Si detectamos una cuenta de un menor, la borramos.' },
  { title: 'Tu Instagram, solo con match', body: 'Nadie lo ve hasta que los dos queréis conectar. Antes, los demás solo ven tu nombre, tu edad, tu frase y lo que escucháis los dos.' },
  { title: 'Tu música no se expone', body: 'Los demás solo ven lo que compartís. Las páginas públicas de artistas son cifras de conjunto, nunca de menos de 3 personas.' },
  { title: 'Bloquear y denunciar', body: 'Con un toque desaparecéis el uno para el otro. Las denuncias las revisa una persona y puede suspender la cuenta.' },
  { title: 'Tú decides qué buscas', body: 'Amistad, ligar o lo que surja. Lo que buscas solo se usa para emparejarte y lo puedes cambiar cuando quieras.' },
  { title: 'Te vas cuando quieras', body: 'Descargas tus datos o borras tu cuenta desde tu perfil. Se borra todo al momento.' },
];

const FAQ = [
  ['¿Es gratis?', 'Sí. Sintonía es gratis y no tiene anuncios.'],
  ['¿Es una app de citas?', 'No solo. Al crear tu perfil eliges si buscas amistad, ligar o lo que surja, y solo te emparejamos con quien busca algo compatible.'],
  ['¿Necesito Spotify?', 'No. Puedes usar una playlist pública de Deezer o exportar cualquier playlist a CSV con Exportify o TuneMyMusic. Sintonía no está relacionada con Spotify ni con Deezer.'],
  ['¿Quién puede ver mi perfil?', 'Solo personas registradas de tu provincia que buscan algo compatible contigo. Si activas «Toda España», también quien lo tenga activado en otras provincias.'],
  ['¿Cuándo se comparte mi Instagram?', 'Solo cuando hay match: tú le dedicas una canción a alguien y esa persona te dedica otra (o al revés).'],
  ['¿Cómo se calcula el porcentaje?', 'Comparamos vuestros artistas y canciones, dando más peso a lo que escucha poca gente. El número te dice cuánta más sintonía tenéis que el resto de parejas.'],
  ['¿Y si en mi provincia aún no hay nadie?', 'Puedes buscar en toda España mientras tanto e invitar a gente con tu enlace personal. Cada persona que entra cuenta.'],
  ['¿Qué hago si alguien me incomoda?', 'Bloquéale desde su perfil: dejaréis de veros al instante. Si además nos cuentas el motivo, lo revisamos.'],
  ['¿Puedo borrar mi cuenta?', 'Sí, desde tu perfil. Se eliminan tu cuenta, tu música, tus matches y tus mensajes en el momento. También puedes descargar antes una copia de tus datos.'],
];

export default function LandingSections({ onSignup }) {
  return (
    <div className="landing-more">
      <section className="lm-section" aria-labelledby="lm-preview">
        <h2 id="lm-preview">Así es por dentro</h2>
        <AppPreview />
      </section>

      <section className="lm-section" aria-labelledby="lm-how">
        <h2 id="lm-how">Cómo funciona</h2>
        <ol className="lm-steps">
          {STEPS.map((s) => (
            <li key={s.title}><h3>{s.title}</h3><p>{s.body}</p></li>
          ))}
        </ol>
      </section>

      <section className="lm-section lm-safety" aria-labelledby="lm-safety">
        <h2 id="lm-safety">Tu seguridad va primero</h2>
        <ul className="lm-safety-grid">
          {SAFETY.map((s) => (
            <li key={s.title}><h3>{s.title}</h3><p>{s.body}</p></li>
          ))}
        </ul>
        <p className="lm-tip">
          Sintonía no verifica la identidad de nadie. Si quedas con alguien, que sea en un sitio público y avisa a alguien de confianza.
        </p>
      </section>

      <section className="lm-section" aria-labelledby="lm-faq">
        <h2 id="lm-faq">Preguntas frecuentes</h2>
        <div className="lm-faq">
          {FAQ.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="lm-cta">
        <h2>¿Con quién tienes sintonía?</h2>
        <button type="button" className="btn signal big" onClick={onSignup}>Empieza ahora</button>
      </section>

      <footer className="lm-footer">
        <nav aria-label="Información legal">
          <Link to="/privacidad">Privacidad</Link>
          <Link to="/terminos">Condiciones</Link>
          {LEGAL.contact && !LEGAL.contact.startsWith('[') && <a href={`mailto:${LEGAL.contact}`}>Contacto</a>}
        </nav>
        <p>Sintonía es un proyecto independiente hecho en {LEGAL.city}. Solo para mayores de 18 años.</p>
      </footer>
    </div>
  );
}
