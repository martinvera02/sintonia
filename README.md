# 🎧 Sintonía

Encuentra a tu alma gemela musical **en tu provincia**. Importas tu música, la app calcula con quién tienes más sintonía, y si los dos queréis conectar os pasáis el Instagram y podéis retaros a adivinar canciones.

## Stack

- **Frontend:** React 18 + Vite + React Router
- **Backend:** Supabase (Postgres + Auth con enlace mágico + RLS + funciones RPC)
- **API serverless:** funciones `/api` de Vercel (importación de Last.fm/Deezer/CSV y previews de audio)
- **Música:** Last.fm (historial real), Deezer (playlists públicas + previews de 30 s), CSV de Exportify/TuneMyMusic (Spotify y otros)

> ¿Por qué no la API de Spotify? Desde febrero de 2026, una app nueva en Development Mode solo admite 5 usuarios y la cuota ampliada exige ~250k usuarios activos al mes. Por eso se entra con Last.fm, Deezer o un CSV.

## Puesta en marcha

1. **Supabase**
   - Crea un proyecto en supabase.com.
   - En *SQL Editor*, pega y ejecuta entero `supabase/schema.sql`.
   - En *Authentication → URL Configuration*, añade `http://localhost:3000` y tu dominio de Vercel a *Redirect URLs*.
2. **Last.fm API key** (opcional): créala en https://www.last.fm/api/account/create (es gratis), ponla en `LASTFM_API_KEY` y añade `VITE_LASTFM_ENABLED=true` para que la opción aparezca en la app. Sin ella, Last.fm queda oculto.
3. **Variables de entorno**: copia `.env.example` a `.env` y rellénalo.
4. **Instalar y arrancar**
   ```bash
   npm install
   npm i -g vercel
   vercel dev        # levanta Vite + las funciones /api en http://localhost:3000
   ```
   `npm run dev` solo levanta el frontend: la importación y el juego necesitan `vercel dev`.
5. **Desplegar**: `vercel` (y añade las 3 variables de entorno en el panel de Vercel).

## Cómo funciona la compatibilidad

Cada usuario es un vector de artistas. El peso de cada artista combina:
- **Cuánto lo escuchas**: reproducciones en Last.fm, o número de canciones en la playlist, suavizado con un logaritmo.
- **Lo raro que es (IDF)**: compartir un grupo con pocos oyentes cuenta mucho más que compartir a Bad Bunny.

La sintonía bruta es la similitud coseno entre los dos vectores (`√coseno × 100`), y es la que ordena el ranking. El número que se muestra es un **percentil**: `refresh_calibration()` calcula cada día (desde `/api/keepalive`, como mucho cada 6 h) la sintonía de todas las parejas de una muestra de hasta 300 personas, y "91 %" significa más sintonía que el 91 % de las parejas que comparten algo. Con menos de 30 parejas se muestra la bruta. Para forzar el recálculo: `select refresh_calibration(true);` desde el editor SQL o con una cuenta de moderación.

Todo se calcula en Postgres (`find_soulmates`) y solo entre personas de tu provincia que sean compatibles por modo (amistad o ligar) y por preferencias.

## Privacidad y seguridad

- Nadie puede leer perfiles ajenos directamente: RLS solo deja ver tu propia fila. Los datos de otros llegan por funciones que devuelven lo justo (nombre, edad y artistas en común).
- El Instagram vive en una tabla aparte y solo se devuelve en `my_matches()` cuando hay match mutuo.
- Las respuestas del juego nunca llegan al cliente antes de responder cada ronda.
- Solo mayores de 18 (validado en el servidor), un máximo de 30 likes al día, y bloquear o denunciar rompe el match en ambos sentidos.

## Estructura

```
api/            funciones serverless (import, previews)
supabase/       schema.sql
src/
  components/   Layout, ProfileForm, LikeModal, SongPreview
  context/      AuthContext
  lib/          supabase, importers (CSV), constants
  pages/        Login, Onboarding, ImportMusic, Soulmates, Matches, Game, Profile
```

## Próximas iteraciones

- Panel de admin para revisar denuncias (tabla `reports`)
- Borrar cuenta desde la app (requiere una Edge Function con la service role)
- Tarjeta compartible para historias de Instagram con tu % de compatibilidad
- Ranking de toda España, voluntario y recíproco (`profiles.national`, `set_national`)
- Tarjetas para compartir (`/og.png` y `/api/og?artist=slug`, con satori + resvg) y página 404 propia
- Plantillas de email en español en `supabase/templates/` (requieren SMTP propio para aplicarlas)
- «Descubre su música»: con match, las canciones de la otra persona que no tienes (primero de artistas que compartís), con preview
- Mapa de España: el artista más característico de cada provincia
- Coincidencia por conciertos (gente compatible que va al mismo concierto)
- Rate limiting en `/api/import`

## Pruebas

```bash
npm test              # todo
npm run test:unit     # CSV, normalización de artistas, errores, contraseñas (instantáneo)
npm run test:sql      # toda la lógica de la base de datos en un Postgres real en memoria (~30 s)
npm run test:e2e      # la app en Chrome (móvil y escritorio) contra un Supabase simulado (~1 min)
```

- **SQL** (`tests/sql`): PGlite carga `supabase/schema.sql` imitando a Supabase (claims del JWT, roles `anon`/`authenticated`, RLS). Cubre perfiles y consentimientos, compatibilidad, likes y matches, invitaciones, juego, moderación, avisos, permisos y el seed de demo.
- **End-to-end** (`tests/e2e`): compila con `.env.e2e` (Supabase falso) y `tests/e2e/mock.js` responde a la app. La primera vez: `npx playwright install chromium`.
- **GitHub Actions** (`.github/workflows/tests.yml`) lo ejecuta todo en cada push y pull request.

Si cambias el esquema, añade la migración en `supabase/migrations/`, pégala también al final de `schema.sql` y ejecuta `npm run test:sql`.
