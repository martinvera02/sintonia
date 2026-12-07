-- =====================================================================
-- 006 — Compatibilidad 2.0: artistas + canciones y explicación concreta
--
-- Cada persona es un vector de "rasgos" musicales:
--   · artistas (peso = cuánto lo escucha)
--   · canciones (peso fijo 0,6: tener la misma canción guardada es una señal fuerte)
-- Ambos se multiplican por su rareza (IDF): compartir algo minoritario pesa más.
-- La sintonía es el coseno entre vectores, mostrado como √coseno × 100.
-- Una sola función calcula los pesos para que ranking e invitaciones coincidan siempre.
-- =====================================================================

create index if not exists user_tracks_key_idx on public.user_tracks(track_key);

drop function if exists private.feature_weights(uuid[]);
create function private.feature_weights(p_users uuid[])
returns table (user_id uuid, fkey text, kind text, label text, w float8, idf float8)
language sql stable security definer set search_path = public as $$
  with total as (
    select greatest(count(*), 1)::float8 as n from profiles where last_import_at is not null
  ),
  f as (
    select ua.user_id, 'a:' || ua.artist_key as fkey, 'artist'::text as kind, ua.artist_name as label, ua.weight::float8 as base
    from user_artists ua where ua.user_id = any(p_users)
    union all
    select ut.user_id, 't:' || ut.track_key, 'track', ut.title || ' — ' || ut.artist_name, 0.6
    from user_tracks ut where ut.user_id = any(p_users)
  ),
  df as (
    select 'a:' || artist_key as fkey, count(*)::float8 as n from user_artists
    where artist_key in (select substr(fkey, 3) from f where kind = 'artist') group by artist_key
    union all
    select 't:' || track_key, count(*)::float8 from user_tracks
    where track_key in (select substr(fkey, 3) from f where kind = 'track') group by track_key
  )
  select f.user_id, f.fkey, f.kind, f.label,
         f.base * ln(1 + (select n from total) / df.n),
         ln(1 + (select n from total) / df.n)
  from f join df on df.fkey = f.fkey;
$$;

-- Cuántas personas (con música, no suspendidas) escuchan un rasgo, en una provincia o en total
create or replace function private.feature_listeners(p_fkey text, p_province text)
returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from profiles p
  where p.last_import_at is not null and p.suspended_at is null
    and (p_province is null or p.province = p_province)
    and case when left(p_fkey, 2) = 'a:'
             then exists (select 1 from user_artists ua where ua.user_id = p.id and ua.artist_key = substr(p_fkey, 3))
             else exists (select 1 from user_tracks ut where ut.user_id = p.id and ut.track_key = substr(p_fkey, 3)) end;
$$;

-- ---------------------------------------------------------------------
-- Ranking de tu provincia
-- ---------------------------------------------------------------------
drop function if exists public.find_soulmates(int);

create function public.find_soulmates(p_limit int default 30)
returns table (
  user_id uuid, display_name text, age int, relation text, bio text,
  score int, shared text[], i_liked boolean,
  shared_tracks text[], highlight jsonb
)
language sql stable security definer set search_path = public, private as $$
  with me as (
    select p.* from profiles p where p.id = auth.uid()
  ),
  candidates as (
    select p.id,
      case
        when me.mode in ('ligar', 'ambos') and p.mode in ('ligar', 'ambos')
             and p.gender = any(me.looking_for) and me.gender = any(p.looking_for)
          then 'ligar'
        when me.mode in ('amistad', 'ambos') and p.mode in ('amistad', 'ambos')
          then 'amistad'
      end as relation
    from profiles p, me
    where p.province = me.province
      and p.id <> me.id
      and p.last_import_at is not null
      and p.suspended_at is null
      and me.suspended_at is null
      and (not p.is_demo or me.is_demo or exists (select 1 from admins ad where ad.user_id = me.id))
      and not exists (select 1 from blocks b
                      where (b.blocker = me.id and b.blocked = p.id)
                         or (b.blocker = p.id and b.blocked = me.id))
  ),
  valid as (select * from candidates where relation is not null),
  fw as (
    select * from private.feature_weights(array(select id from valid) || array[auth.uid()])
  ),
  norms as (select fw.user_id, sqrt(sum(fw.w * fw.w)) as norm from fw group by fw.user_id),
  mine as (select fkey, kind, label, w, idf from fw where fw.user_id = auth.uid()),
  dots as (
    select o.user_id,
           sum(o.w * m.w) as dot,
           (array_agg(m.label order by o.w * m.w desc, m.label) filter (where m.kind = 'artist'))[1:5] as shared,
           (array_agg(m.label order by o.w * m.w desc, m.label) filter (where m.kind = 'track'))[1:3] as shared_tracks,
           -- lo más revelador = lo más raro que compartís (el peso solo desempata)
           (array_agg(m.fkey order by m.idf desc, o.w * m.w desc, m.label))[1] as top_key,
           (array_agg(m.label order by m.idf desc, o.w * m.w desc, m.label))[1] as top_label
    from fw o join mine m on m.fkey = o.fkey
    where o.user_id <> auth.uid()
    group by o.user_id
  ),
  ranked as (
    select d.*, least(100, round(100 * sqrt(d.dot / nullif(nc.norm * nm.norm, 0))))::int as score
    from dots d
    join norms nc on nc.user_id = d.user_id
    cross join (select norm from norms where norms.user_id = auth.uid()) nm
    order by score desc nulls last
    limit least(greatest(p_limit, 1), 100)
  )
  select p.id, p.display_name, date_part('year', age(p.birthdate))::int, v.relation, p.bio,
         r.score,
         coalesce(r.shared, '{}'::text[]),
         exists (select 1 from likes l where l.from_user = auth.uid() and l.to_user = p.id),
         coalesce(r.shared_tracks, '{}'::text[]),
         jsonb_build_object(
           'kind', case when left(r.top_key, 2) = 't:' then 'track' else 'artist' end,
           'label', r.top_label,
           'listeners', private.feature_listeners(r.top_key, (select province from me)),
           'scope', (select province from me)
         )
  from ranked r
  join profiles p on p.id = r.user_id
  join valid v on v.id = r.user_id
  order by r.score desc nulls last;
$$;

-- ---------------------------------------------------------------------
-- Sintonía entre dos personas concretas (invitaciones): misma fórmula
-- ---------------------------------------------------------------------
drop function if exists public.pair_similarity(uuid, uuid);

create function public.pair_similarity(a uuid, b uuid)
returns table (score int, shared text[], shared_tracks text[], top_key text, top_label text)
language sql stable security definer set search_path = public, private as $$
  with fw as (select * from private.feature_weights(array[a, b])),
  na as (select sqrt(sum(fw.w * fw.w)) as n from fw where fw.user_id = a),
  nb as (select sqrt(sum(fw.w * fw.w)) as n from fw where fw.user_id = b),
  d as (
    select sum(x.w * y.w) as dot,
           (array_agg(x.label order by x.w * y.w desc, x.label) filter (where x.kind = 'artist'))[1:5] as shared,
           (array_agg(x.label order by x.w * y.w desc, x.label) filter (where x.kind = 'track'))[1:3] as shared_tracks,
           (array_agg(x.fkey order by x.idf desc, x.w * y.w desc, x.label))[1] as top_key,
           (array_agg(x.label order by x.idf desc, x.w * y.w desc, x.label))[1] as top_label
    from fw x join fw y on x.fkey = y.fkey and x.user_id = a and y.user_id = b
  )
  select coalesce(least(100, round(100 * sqrt(d.dot / nullif(na.n * nb.n, 0))))::int, 0),
         coalesce(d.shared, '{}'::text[]),
         coalesce(d.shared_tracks, '{}'::text[]),
         d.top_key, d.top_label
  from d, na, nb;
$$;

create or replace function public.compare_with_invite(p_code text)
returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare
  v_uid uuid := auth.uid();
  v_other profiles;
  v_me profiles;
  r record;
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  select * into v_other from profiles where invite_code = lower(trim(p_code));
  if v_other.id is null or v_other.suspended_at is not null then raise exception 'Ese enlace no existe o ya no está activo'; end if;
  if v_other.id = v_uid then
    return jsonb_build_object('self', true, 'display_name', v_other.display_name);
  end if;
  select * into v_me from profiles where id = v_uid;
  if v_me.last_import_at is null then raise exception 'Importa tu música para ver vuestra sintonía'; end if;
  if exists (select 1 from blocks where (blocker = v_uid and blocked = v_other.id) or (blocker = v_other.id and blocked = v_uid)) then
    raise exception 'Este enlace no está disponible';
  end if;

  insert into invite_links (inviter, invitee) values (v_other.id, v_uid) on conflict do nothing;
  select * into r from pair_similarity(v_uid, v_other.id);

  return jsonb_build_object(
    'self', false,
    'user_id', v_other.id,
    'display_name', v_other.display_name,
    'age', date_part('year', age(v_other.birthdate))::int,
    'province', v_other.province,
    'bio', v_other.bio,
    'score', r.score,
    'shared', to_jsonb(r.shared),
    'shared_tracks', to_jsonb(r.shared_tracks),
    'highlight', case when r.top_key is null then null else jsonb_build_object(
      'kind', case when left(r.top_key, 2) = 't:' then 'track' else 'artist' end,
      'label', r.top_label,
      -- entre provincias distintas, contamos oyentes en toda Sintonía
      'listeners', private.feature_listeners(r.top_key, case when v_me.province = v_other.province then v_me.province end),
      'scope', case when v_me.province = v_other.province then v_me.province end
    ) end,
    'i_liked', exists (select 1 from likes where from_user = v_uid and to_user = v_other.id)
  );
end $$;

-- ---------------------------------------------------------------------
-- PERMISOS
-- ---------------------------------------------------------------------
revoke execute on function private.feature_weights(uuid[]) from public;
revoke execute on function private.feature_listeners(text, text) from public;
revoke execute on function public.find_soulmates(int) from public, anon;
grant execute on function public.find_soulmates(int) to authenticated;
revoke execute on function public.pair_similarity(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.compare_with_invite(text) from public, anon;
grant execute on function public.compare_with_invite(text) to authenticated;
