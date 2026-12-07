import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { LEGAL } from '../lib/legal';
import { Logo, Screen } from '../components/ui';

function Privacy() {
  return (
    <>
      <h1 className="title">Política de privacidad</h1>
      <p className="fine">Última actualización: {LEGAL.updated}</p>

      <h2>Quién trata tus datos</h2>
      <p>Sintonía es un proyecto personal de {LEGAL.owner}, con domicilio en {LEGAL.city} (España). Para cualquier cuestión sobre tus datos escribe a <strong>{LEGAL.contact}</strong>.</p>

      <h2>Qué datos usamos y para qué</h2>
      <ul>
        <li><strong>Cuenta</strong>: tu email y tu contraseña (guardada cifrada, nadie puede leerla). Sirven para que entres.</li>
        <li><strong>Perfil</strong>: nombre, fecha de nacimiento (los demás solo ven tu edad), provincia, cómo te identificas, qué buscas, tu frase y tu usuario de Instagram. Sirven para presentarte a gente con sintonía.</li>
        <li><strong>Tu música</strong>: los artistas y canciones que importas. Sirven para calcular la compatibilidad. Nadie ve tu lista entera: solo los artistas que compartes con cada persona.</li>
        <li><strong>Actividad</strong>: las canciones y mensajes que dedicas, tus matches, partidas, bloqueos y denuncias. Sirven para que la app funcione y para mantenerla segura.</li>
        <li><strong>Estadísticas públicas</strong>: en las páginas de cada artista publicamos cifras de conjunto (cuánta gente le escucha, en qué provincias y qué más escuchan). Son anónimas y nunca bajan de 3 personas, así que nadie puede saber qué escuchas tú.</li>
        <li><strong>Avisos</strong>: si los activas, un identificador técnico de tu navegador para enviarte notificaciones.</li>
      </ul>

      <h2>Datos especialmente protegidos</h2>
      <p>Si usas el modo <em>Ligar</em> o <em>Lo que surja</em>, tus preferencias (a quién te interesa conocer) pueden revelar tu orientación sexual, que es una categoría especial de datos. Solo las tratamos con tu <strong>consentimiento expreso</strong>, que das al marcar la casilla correspondiente, y solo para emparejarte. Puedes retirarlo cuando quieras cambiando al modo <em>Amistad</em>: en ese momento borramos esas preferencias.</p>

      <h2>Base legal</h2>
      <p>Tratamos tus datos para prestarte el servicio que pides al registrarte (art. 6.1.b RGPD), con tu consentimiento para los datos especialmente protegidos y los avisos (arts. 6.1.a y 9.2.a), y por interés legítimo en mantener la seguridad de la comunidad cuando gestionamos denuncias y bloqueos (art. 6.1.f).</p>

      <h2>Quién más interviene</h2>
      <ul>
        <li><strong>Supabase</strong>: aloja la base de datos y las cuentas, en servidores de la Unión Europea.</li>
        <li><strong>Vercel</strong> (EE. UU.): sirve la web y analiza la música que importas. Las transferencias se amparan en el Marco de Privacidad de Datos UE-EE. UU. y en cláusulas contractuales tipo.</li>
        <li><strong>Deezer</strong>: buscamos tus canciones en su catálogo, sin enviar quién eres, y tu navegador descarga de sus servidores los fragmentos de audio del juego.</li>
        <li><strong>Last.fm</strong>, si lo usas: leemos tus artistas más escuchados de tu perfil público.</li>
        <li><strong>Servicios de notificaciones</strong> de Google, Apple o Mozilla, según tu navegador, si activas los avisos.</li>
      </ul>
      <p>No vendemos tus datos ni los usamos para publicidad.</p>

      <h2>Quién ve qué</h2>
      <p>La gente de tu provincia con la que tienes sintonía ve tu nombre, edad, frase y los artistas en común. Tu <strong>Instagram</strong> solo se muestra cuando los dos habéis querido conoceros. Quien te bloquea deja de verte y tú a él.</p>

      <h2>Cuánto tiempo los guardamos</h2>
      <p>Mientras tengas cuenta. Al eliminarla se borra todo al momento: perfil, música, likes, matches, partidas y avisos. Las copias de seguridad técnicas de Supabase se renuevan en unos días.</p>

      <h2>Tus derechos</h2>
      <ul>
        <li><strong>Acceso y portabilidad</strong>: en <em>Tú → Cuenta → Descargar mis datos</em>.</li>
        <li><strong>Rectificación</strong>: edita tu perfil cuando quieras.</li>
        <li><strong>Supresión</strong>: en <em>Tú → Cuenta → Eliminar cuenta</em>.</li>
        <li><strong>Retirar consentimientos</strong>: cambia al modo Amistad o desactiva los avisos.</li>
        <li><strong>Oposición y limitación</strong>: escríbenos a {LEGAL.contact}.</li>
      </ul>
      <p>Si crees que no hemos atendido bien tus derechos, puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).</p>

      <h2>Edad mínima</h2>
      <p>Sintonía es solo para mayores de 18 años. Si detectamos una cuenta de un menor, la eliminamos.</p>

      <h2>Cookies y almacenamiento</h2>
      <p>No usamos cookies de publicidad ni de analítica. Solo guardamos en tu navegador lo imprescindible para mantener tu sesión y recordar pequeñas preferencias, como si ya has cerrado un aviso.</p>
    </>
  );
}

function Terms() {
  return (
    <>
      <h1 className="title">Condiciones de uso</h1>
      <p className="fine">Última actualización: {LEGAL.updated}</p>

      <h2>Qué es Sintonía</h2>
      <p>Una app gratuita que compara tu música con la de otras personas de tu provincia para que conozcáis a gente con gustos parecidos, para amistad o para algo más.</p>

      <h2>Requisitos</h2>
      <ul>
        <li>Tener 18 años o más.</li>
        <li>Usar tus propios datos y tu propio Instagram.</li>
        <li>Una cuenta por persona.</li>
      </ul>

      <h2>Normas de convivencia</h2>
      <p>No está permitido acosar, insultar, suplantar a otras personas, enviar contenido sexual no solicitado, hacer spam ni usar Sintonía con fines comerciales. Lo que escribes (tu frase y los mensajes que acompañan a las canciones) es responsabilidad tuya.</p>

      <h2>Moderación</h2>
      <p>Puedes bloquear y denunciar a cualquiera. Revisamos las denuncias y podemos suspender o eliminar cuentas que incumplan estas normas, sin previo aviso si el caso es grave.</p>

      <h2>Tu Instagram</h2>
      <p>Solo se comparte cuando hay interés mutuo. Lo que ocurra después fuera de Sintonía ya no depende de nosotros: queda con cuidado y en sitios públicos.</p>

      <h2>El servicio</h2>
      <p>Sintonía se ofrece tal cual, como proyecto personal en desarrollo. Puede tener fallos, cambiar o dejar de funcionar. La compatibilidad es una estimación a partir de la música importada, no una garantía de nada.</p>

      <h2>Cambios</h2>
      <p>Si cambiamos estas condiciones de forma importante, te lo pediremos aceptar de nuevo al entrar.</p>

      <h2>Ley aplicable</h2>
      <p>Se aplica la legislación española. Contacto: {LEGAL.contact}.</p>
    </>
  );
}

export default function Legal({ kind }) {
  useEffect(() => { window.scrollTo(0, 0); }, [kind]);
  return (
    <div className="solo">
      <header className="solo-top">
        <Link to="/" aria-label="Volver a Sintonía"><Logo /></Link>
        <Link className="btn text" to={kind === 'privacy' ? '/terminos' : '/privacidad'}>
          {kind === 'privacy' ? 'Condiciones' : 'Privacidad'}
        </Link>
      </header>
      <Screen className="narrow legal">
        {kind === 'privacy' ? <Privacy /> : <Terms />}
        <Link className="btn ghost full" to="/">Volver a Sintonía</Link>
      </Screen>
    </div>
  );
}
