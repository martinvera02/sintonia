# Sintonía

**Alguien en tu provincia escucha lo mismo que tú.** Sintonía mide tu compatibilidad musical con la gente de tu provincia. Si los dos queréis conectar, os pasáis el Instagram y podéis retaros a adivinar canciones.

🔗 **[sintonia-seven-chi.vercel.app](https://sintonia-seven-chi.vercel.app)**

![Pantallas de Sintonía: portada, tu mayor sintonía, descubre su música y página pública de un artista](docs/screens/hero.png)

<p align="center"><img src="docs/sintonia.gif" width="270" alt="Vídeo promocional de 18 segundos con la identidad visual de Sintonía" /></p>

## Qué hace

- **Importa tu música**: una playlist pública de Deezer o el CSV de una playlist de Spotify (Exportify o TuneMyMusic). Last.fm es opcional.
- **Calcula tu sintonía** con la gente de tu provincia, o de toda España si lo activas tú y la otra persona. Te dice qué os une y el dato más raro que compartís: «Solo 3 personas en Madrid escuchan a…».
- **Conectáis si os apetece**: le dedicas una canción a alguien. Si te la devuelve hay match, y solo entonces os veis el Instagram.
- **Descubre su música**: con match, ves las canciones de la otra persona que tú no tienes, con previews de 30 s.
- **Juego**: retos de adivinar canciones con la música del otro.
- **Páginas públicas por artista** (`/artista/vetusta-morla`): cuánta gente le escucha, dónde y qué más escuchan. Al compartirlas, la imagen se genera al vuelo.
- **Moderación**: denuncias, suspensiones, embudo de métricas y avisos push.

## Stack

| Capa | Tecnología |
| --- | --- |
| Frontend | React 18, Vite, React Router, framer-motion. PWA instalable con avisos push |
| Base de datos y auth | Supabase: Postgres, Auth, RLS, funciones `SECURITY DEFINER`, `pg_net` |
| Funciones | Vercel: importación de música, previews de audio, imágenes Open Graph (satori + resvg), cron diario |
| Avisos | Supabase Edge Function con Web Push (VAPID), disparada desde triggers de Postgres |
| Calidad | `node:test` + PGlite (SQL), Playwright (e2e + axe), GitHub Actions |

> **¿Por qué no la API de Spotify?** Desde febrero de 2026, una app nueva en modo desarrollo solo admite 5 usuarios, y la cuota ampliada exige unos 250.000 usuarios activos al mes. Por eso la música entra por Deezer o por CSV.

## Arquitectura

```mermaid
flowchart LR
  U[Navegador / PWA] -->|supabase-js| SB[(Supabase<br/>Postgres + Auth + RLS)]
  U -->|/api/import, /api/previews| V[Funciones Vercel]
  V -->|catálogo y previews| DZ[Deezer API]
  V -->|RPC con clave pública| SB
  SB -->|trigger → pg_net| EF[Edge Function push]
  EF -->|Web Push| U
  C[Vercel Cron diario] -->|/api/keepalive| V
  S[Redes sociales] -->|/artista/:slug, /api/og| V
```

El navegador no lee nunca tablas de otras personas. Todo lo que ve de los demás llega por funciones RPC que devuelven lo justo.

## Decisiones técnicas

**Compatibilidad.** Cada persona es un vector de artistas y canciones:
- **Peso de cada elemento:** cuánto lo escuchas, suavizado con un logaritmo.
- **Rareza (IDF):** compartir un grupo con pocos oyentes cuenta mucho más que compartir a la artista más escuchada del país.
- **Sintonía bruta:** la similitud coseno (`√coseno × 100`). Es lo que ordena el ranking.

**Calibración por percentiles.** La sintonía bruta sale baja cuando las bibliotecas son grandes, así que el número que se muestra es un percentil. Una vez al día, `refresh_calibration()` calcula la sintonía de todas las parejas de una muestra. Un «91 %» significa más sintonía que el 91 % de las parejas que comparten algo. Con menos de 30 parejas se muestra la cifra bruta.

**Privacidad por diseño.**
- RLS solo deja leer tu propia fila. El Instagram vive en una tabla aparte y solo lo devuelve `my_matches()` cuando hay match mutuo.
- Las páginas públicas de artista solo publican cifras de conjunto, y nunca por debajo de 3 personas, para que nadie pueda deducir quién escucha qué.
- El ranking de toda España es **voluntario y recíproco**: para ver a otras provincias tienes que aparecer tú.
- Las preferencias para ligar pueden revelar la orientación sexual (categoría especial del RGPD), así que solo se tratan con consentimiento expreso.
- Hay exportación de datos y borrado de cuenta inmediato.

**Avisos sin servidor propio.** Los triggers de `likes` y `games` llaman a una Edge Function con `pg_net`. La función genera y guarda sus propias claves VAPID, y nadie maneja secretos a mano.

**Arranque en frío.** Mientras una provincia tiene menos de 10 personas, la app enseña el progreso y empuja a invitar. Los enlaces personales permiten conectar con gente de otras provincias, y existe el ranking nacional.

## Calidad

| | |
| --- | --- |
| Pruebas de base de datos | **72**, con PGlite imitando Supabase (`auth.uid()`, roles `anon`/`authenticated`, RLS) |
| Pruebas unitarias | **25** |
| Pruebas end-to-end | **44 × 2** (móvil y escritorio), Playwright contra un Supabase simulado |
| Accesibilidad | auditoría axe WCAG 2.1 AA de cada pantalla, dentro de la batería e2e |
| Lighthouse (móvil, portada) | Rendimiento 93 · Accesibilidad 100 · Buenas prácticas 100 · SEO 100 |

Todo corre en GitHub Actions con cada push.

```bash
npm test            # unitarias + base de datos
npm run test:e2e    # end-to-end y accesibilidad
```

## Puesta en marcha

1. **Supabase.** Crea un proyecto y ejecuta entero `supabase/schema.sql` en el *SQL Editor* (es idempotente y ya incluye las migraciones de `supabase/migrations/`). En *Authentication → URL Configuration*, añade `http://localhost:3000` y tu dominio a *Redirect URLs*.
2. **Variables de entorno.** Copia `.env.example` a `.env`:
   - `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (obligatorias)
   - `LASTFM_API_KEY` y `VITE_LASTFM_ENABLED=true` (opcional: sin ellas Last.fm no aparece)
   - `CRON_SECRET` (opcional: protege `/api/keepalive`)
3. **Arrancar.**
   ```bash
   npm install
   npx vercel dev     # Vite + funciones /api en http://localhost:3000
   ```
   `npm run dev` solo levanta el frontend: la importación y el juego necesitan las funciones.
4. **Desplegar** en Vercel con las mismas variables. El cron diario de `vercel.json` mantiene Supabase activo y recalibra el porcentaje.
5. **Opcional:**
   - **Emails en español:** las plantillas están en `supabase/templates/` y Supabase exige SMTP propio para usarlas.
   - **Demo de 100 usuarios:** `supabase/seed/demo.sql`, visible solo para moderación. Se borra con `admin_purge_demo()`.

## Estructura

```
api/                 funciones de Vercel: import, previews, og, artista, keepalive
docs/                capturas y GIF del README
scripts/             demo y generación de og.png
supabase/
  schema.sql         esquema completo e idempotente
  migrations/        cambios incrementales (002–011)
  functions/push/    Edge Function de avisos
  templates/         emails en español
src/
  components/        Dial, Wave, hojas, escaparate de la portada…
  context/           sesión y perfil
  lib/               cliente Supabase, importadores, cálculo de textos, legal
  pages/             una por pantalla (cargadas bajo demanda)
tests/
  sql/  unit/  e2e/
```

---

Hecho en Madrid por [@martinvera02](https://github.com/martinvera02).
