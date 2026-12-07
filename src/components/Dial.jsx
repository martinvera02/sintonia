import { Link } from 'react-router-dom';
import { RELATION_LABEL } from '../lib/constants';
import Wave from './Wave';
import { CountUp, Icon } from './ui';
import StoryShare from './StoryShare';
import HowScore from './HowScore';
import { artistPath } from '../lib/artist';
import { highlightText, sharedTracksText } from '../lib/compat.js';

export function sharedText(shared) {
  if (!shared?.length) return '';
  if (shared.length === 1) return shared[0];
  return `${shared.slice(0, -1).join(', ')} y ${shared[shared.length - 1]}`;
}

// La tarjeta protagonista: nombre, porcentaje gigante y las dos ondas sincronizándose
export default function Dial({ person, kicker, meta, onLike, onMore }) {
  const subtitle = meta ?? `${person.age} años, ${(RELATION_LABEL[person.relation] ?? '').toLowerCase()}`;
  return (
    <section className="dial">
      <p className="dial-kicker">{kicker}</p>
      <div className="dial-head">
        <div>
          <h1 className="dial-name">{person.display_name}</h1>
          <p className="dial-meta">{subtitle}</p>
        </div>
        <div className="dial-score-wrap">
          <div className="dial-score" aria-label={`${person.score} por ciento de sintonía`}>
            <CountUp value={person.score} delay={0.2} duration={1.8} />
            <span>%</span>
          </div>
          <HowScore score={person.score} name={person.display_name} />
        </div>
      </div>

      <Wave score={person.score} settle delay={0.2} mine="#FFFFFF" amp={32} stroke={5} className="dial-wave" />

      <div className="dial-legend" aria-hidden="true">
        <span><i className="dot dot-me" /> Tú</span>
        <span><i className="dot dot-them" /> {person.display_name}</span>
      </div>

      {person.bio && <p className="dial-bio">“{person.bio}”</p>}
      {person.highlight?.label && <p className="dial-highlight">{highlightText(person.highlight)}</p>}
      {person.highlight?.kind === 'artist' && (
        <Link className="dial-artist-link" to={artistPath(person.highlight.label)}>¿Quién más escucha a {person.highlight.label}?</Link>
      )}
      <p className="dial-shared">
        {person.shared?.length ? `Os une ${sharedText(person.shared)}.` : 'Todavía no tenéis artistas en común. Quizá os descubráis música.'}
        {person.shared_tracks?.length > 0 && <> {sharedTracksText(person.shared_tracks)}</>}
      </p>

      <div className="dial-actions">
        {onMore && (
          <button className="btn icon on-dark" aria-label={`Más opciones para ${person.display_name}`} onClick={onMore}>
            <Icon name="more" />
          </button>
        )}
        {person.i_liked ? (
          <button className="btn signal big" disabled>Esperando su respuesta</button>
        ) : (
          <button className="btn signal big" onClick={onLike}>Quiero conocerle</button>
        )}
      </div>
      <div className="dial-share">
        <StoryShare kind="match" score={person.score} shared={person.shared} otherName={person.display_name}
          className="btn text on-dark" />
      </div>
    </section>
  );
}
