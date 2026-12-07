-- =====================================================================
-- 011 — Páginas públicas por artista (/artista/:slug)
--
-- Solo cifras agregadas y anónimas: cuánta gente escucha a un artista,
-- en qué provincias y qué más escuchan. Nunca se publica un recuento por
-- debajo de 3 personas, para que nadie pueda deducir quién escucha qué.
-- No cuentan perfiles de demo, suspendidos ni sin música.
-- =====================================================================

create or replace function private.artist_slug(p_key text)
returns text language sql immutable as $$
  select trim(both '-' from regexp_replace(lower(p_key), '[^a-z0-9ñç]+', '-', 'g'));
$$;

create or replace function public.artist_page(p_slug text)
returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare
  k_min constant int := 3;
  v_slug text := private.artist_slug(coalesce(p_slug, ''));
  v_keys text[];
  v_name text;
  v_total int;
begin
  if v_slug = '' then return null; end if;

  -- varias grafías pueden dar el mismo slug ("AC/DC" y "AC DC")
  select array_agg(distinct a.artist_key) into v_keys
  from user_artists a where private.artist_slug(a.artist_key) = v_slug;
  if v_keys is null then return null; end if;

  drop table if exists pg_temp._listeners;
  create temp table _listeners on commit drop as
  select distinct p.id, p.province
  from user_artists a join profiles p on p.id = a.user_id
  where a.artist_key = any(v_keys)
    and not p.is_demo and p.suspended_at is null and p.last_import_at is not null;

  select count(*) into v_total from _listeners;
  select a.artist_name into v_name
  from user_artists a where a.artist_key = any(v_keys)
  group by a.artist_name order by count(*) desc, a.artist_name limit 1;

  if v_total < k_min then
    drop table _listeners;
    return jsonb_build_object('slug', v_slug, 'name', v_name, 'few', true);
  end if;

  return jsonb_build_object(
    'slug', v_slug,
    'name', v_name,
    'few', false,
    'listeners', v_total,
    'members', (select count(*) from profiles where not is_demo and suspended_at is null and last_import_at is not null),
    'provinces', (
      select coalesce(jsonb_agg(jsonb_build_object('province', province, 'n', n) order by n desc, province), '[]'::jsonb)
      from (select province, count(*) as n from _listeners group by province having count(*) >= k_min) x
    ),
    'other_provinces', (
      select coalesce(sum(n), 0) from (select count(*) as n from _listeners group by province having count(*) < k_min) x
    ),
    -- quien escucha a este artista también escucha… (ordenado por afinidad: más coincidencias y menos masivo)
    'related', (
      select coalesce(jsonb_agg(jsonb_build_object('name', name, 'slug', slug, 'n', together) order by score desc, name), '[]'::jsonb)
      from (
        select private.artist_slug(a.artist_key) as slug, min(a.artist_name) as name,
               count(distinct a.user_id) as together,
               count(distinct a.user_id)::float / sqrt(max(g.n)) as score
        from user_artists a
        join _listeners l on l.id = a.user_id
        join lateral (
          select count(distinct a2.user_id) as n from user_artists a2 join profiles p2 on p2.id = a2.user_id
          where a2.artist_key = a.artist_key and not p2.is_demo and p2.suspended_at is null
        ) g on true
        where not (a.artist_key = any(v_keys))
        group by 1
        having count(distinct a.user_id) >= k_min
        order by score desc
        limit 8
      ) r
    )
  );
end $$;

revoke execute on function private.artist_slug(text) from public;
revoke execute on function public.artist_page(text) from public;
grant execute on function public.artist_page(text) to anon, authenticated;
