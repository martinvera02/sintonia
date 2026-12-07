-- =====================================================================
-- 008 — Descubre su música
--
-- Con match mutuo, cada uno puede ver canciones de la otra persona que
-- no tiene. Primero las de artistas que ya escucháis los dos (más fáciles
-- de que gusten), luego lo que más escucha la otra persona.
-- Sin match no se ve nada: la biblioteca de cada uno sigue siendo privada.
-- =====================================================================

create or replace function public.discover_from_match(p_other uuid, p_limit int default 12)
returns table (
  title text, artist_name text, deezer_id bigint, cover_url text,
  reason text   -- 'shared': de un artista que también escuchas · 'theirs': de sus favoritos
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  if p_other is null or not is_match(v_uid, p_other) then
    raise exception 'Solo puedes ver su música cuando hay match';
  end if;

  return query
  with mine_tracks as (
    select lower(t.title) || '|' || lower(t.artist_name) as k, t.track_key
    from user_tracks t where t.user_id = v_uid
  ),
  mine_artists as (
    select lower(a.artist_name) as name, a.artist_key, a.weight from user_artists a where a.user_id = v_uid
  ),
  theirs_artists as (
    select lower(a.artist_name) as name, a.artist_key, a.weight from user_artists a where a.user_id = p_other
  ),
  candidates as (
    select t.title, t.artist_name, t.deezer_id, t.cover_url, t.track_key,
           ma.weight as my_w,
           coalesce(ta.weight, 0) as their_w,
           -- una canción por artista como máximo dos veces, para que haya variedad
           row_number() over (partition by lower(t.artist_name)
                              order by (t.deezer_id is not null) desc, md5(t.track_key || v_uid::text)) as n
    from user_tracks t
    left join mine_artists ma on ma.name = lower(t.artist_name) or ma.artist_key = lower(t.artist_name)
    left join theirs_artists ta on ta.name = lower(t.artist_name) or ta.artist_key = lower(t.artist_name)
    where t.user_id = p_other
      and not exists (select 1 from mine_tracks m
                      where m.track_key = t.track_key
                         or m.k = lower(t.title) || '|' || lower(t.artist_name))
  )
  select c.title, c.artist_name, c.deezer_id, c.cover_url,
         case when c.my_w is not null then 'shared' else 'theirs' end
  from candidates c
  where c.n <= 2
  order by (c.my_w is not null) desc,
           coalesce(c.my_w, 0) + c.their_w desc,
           (c.deezer_id is not null) desc,
           c.n,
           c.title
  limit least(greatest(coalesce(p_limit, 12), 1), 30);
end $$;

revoke execute on function public.discover_from_match(uuid, int) from public, anon;
grant execute on function public.discover_from_match(uuid, int) to authenticated;
