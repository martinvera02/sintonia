-- =====================================================================
-- 010 — Ranking de toda España (voluntario y recíproco)
--
-- Por defecto solo te ve gente de tu provincia. Si activas «toda España»
-- apareces en el ranking nacional de quien también lo tenga activado, y
-- puedes ver el suyo. Se puede desactivar cuando quieras.
-- =====================================================================

alter table public.profiles add column if not exists national boolean not null default false;

create or replace function public.set_national(p_on boolean)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'No has iniciado sesión'; end if;
  update profiles set national = coalesce(p_on, false) where id = auth.uid();
  return coalesce(p_on, false);
end $$;

drop function if exists public.find_soulmates(int);
drop function if exists public.find_soulmates(int, text);

create function public.find_soulmates(p_limit int default 30, p_scope text default 'provincia')
returns table (
  user_id uuid, display_name text, age int, relation text, bio text, province text,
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
    where (case when p_scope = 'espana'
                -- España: solo entre quienes han elegido aparecer en toda España
                then me.national and p.national
                else p.province = me.province end)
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
    -- raw: sintonía bruta (ordena); score: percentil calibrado (se muestra)
    select d.*, least(100, round(100 * sqrt(d.dot / nullif(nc.norm * nm.norm, 0))))::int as raw
    from dots d
    join norms nc on nc.user_id = d.user_id
    cross join (select norm from norms where norms.user_id = auth.uid()) nm
    order by raw desc nulls last
    limit least(greatest(p_limit, 1), 100)
  )
  select p.id, p.display_name, date_part('year', age(p.birthdate))::int, v.relation, p.bio, p.province,
         private.calibrated(r.raw),
         coalesce(r.shared, '{}'::text[]),
         exists (select 1 from likes l where l.from_user = auth.uid() and l.to_user = p.id),
         coalesce(r.shared_tracks, '{}'::text[]),
         jsonb_build_object(
           'kind', case when left(r.top_key, 2) = 't:' then 'track' else 'artist' end,
           'label', r.top_label,
           'listeners', private.feature_listeners(r.top_key, case when p.province = (select province from me) then p.province end),
           'scope', case when p.province = (select province from me) then p.province end
         )
  from ranked r
  join profiles p on p.id = r.user_id
  join valid v on v.id = r.user_id
  order by r.raw desc nulls last, p.display_name;
$$;


create or replace function public.send_like(p_to uuid, p_song_key text, p_message text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_title text; v_artist text; v_deezer bigint;
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  if p_to = v_uid then raise exception 'No puedes darte like a ti mismo'; end if;
  if exists (select 1 from profiles where id = v_uid and suspended_at is not null) then
    raise exception 'Tu cuenta está suspendida';
  end if;
  if exists (select 1 from profiles where id = p_to and suspended_at is not null) then
    raise exception 'No disponible';
  end if;
  if not exists (select 1 from profiles a join profiles b
                   on a.province = b.province or (a.national and b.national)
                 where a.id = v_uid and b.id = p_to)
     and not exists (select 1 from invite_links
                     where (inviter = v_uid and invitee = p_to) or (inviter = p_to and invitee = v_uid)) then
    raise exception 'Solo puedes conectar con gente de tu provincia, de toda España si los dos lo habéis activado, o que te haya invitado';
  end if;
  if exists (select 1 from blocks where (blocker = v_uid and blocked = p_to) or (blocker = p_to and blocked = v_uid)) then
    raise exception 'No disponible';
  end if;
  if (select count(*) from likes where from_user = v_uid and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Has llegado al límite de 30 likes por día';
  end if;

  if p_song_key is not null then
    select title, artist_name, deezer_id into v_title, v_artist, v_deezer
    from user_tracks where user_id = v_uid and track_key = p_song_key;
  end if;

  insert into likes (from_user, to_user, song_title, song_artist, song_deezer_id, message)
  values (v_uid, p_to, v_title, v_artist, v_deezer, nullif(trim(p_message), ''))
  on conflict (from_user, to_user) do update set
    song_title = excluded.song_title, song_artist = excluded.song_artist,
    song_deezer_id = excluded.song_deezer_id, message = excluded.message;

  return public.is_match(v_uid, p_to);
end $$;

revoke execute on function public.set_national(boolean) from public, anon;
grant execute on function public.set_national(boolean) to authenticated;
revoke execute on function public.find_soulmates(int, text) from public, anon;
grant execute on function public.find_soulmates(int, text) to authenticated;
