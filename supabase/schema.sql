-- =====================================================================
-- Sintonía — esquema de Supabase
-- Ejecutar ENTERO en el SQL Editor de Supabase (es idempotente en lo posible).
-- Toda la lógica sensible (compatibilidad, likes, Instagram, juego) va por
-- funciones SECURITY DEFINER: el cliente nunca lee perfiles ajenos directamente.
-- =====================================================================

-- ---------------------------------------------------------------------
-- PROVINCIAS
-- ---------------------------------------------------------------------
create table if not exists public.provinces (
  name text primary key
);

insert into public.provinces (name) values
  ('A Coruña'),('Álava'),('Albacete'),('Alicante'),('Almería'),('Asturias'),('Ávila'),
  ('Badajoz'),('Barcelona'),('Bizkaia'),('Burgos'),('Cáceres'),('Cádiz'),('Cantabria'),
  ('Castellón'),('Ceuta'),('Ciudad Real'),('Córdoba'),('Cuenca'),('Gipuzkoa'),('Girona'),
  ('Granada'),('Guadalajara'),('Huelva'),('Huesca'),('Illes Balears'),('Jaén'),('La Rioja'),
  ('Las Palmas'),('León'),('Lleida'),('Lugo'),('Madrid'),('Málaga'),('Melilla'),('Murcia'),
  ('Navarra'),('Ourense'),('Palencia'),('Pontevedra'),('Salamanca'),('Santa Cruz de Tenerife'),
  ('Segovia'),('Sevilla'),('Soria'),('Tarragona'),('Teruel'),('Toledo'),('Valencia'),
  ('Valladolid'),('Zamora'),('Zaragoza')
on conflict do nothing;

-- ---------------------------------------------------------------------
-- PERFILES
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 30),
  birthdate date not null,
  province text not null references public.provinces(name),
  mode text not null default 'ambos' check (mode in ('amistad', 'ligar', 'ambos')),
  gender text not null check (gender in ('hombre', 'mujer', 'no_binario')),
  looking_for text[] not null default '{}',
  bio text check (bio is null or char_length(bio) <= 160),
  music_source text check (music_source in ('lastfm', 'deezer', 'csv')),
  last_import_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists profiles_province_idx on public.profiles(province) where last_import_at is not null;

-- Instagram aparte: solo se revela mediante my_matches() cuando hay match mutuo
create table if not exists public.private_contacts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  instagram text not null check (instagram ~ '^[A-Za-z0-9._]{1,30}$')
);

-- ---------------------------------------------------------------------
-- BIBLIOTECA MUSICAL
-- ---------------------------------------------------------------------
create table if not exists public.user_artists (
  user_id uuid not null references public.profiles(id) on delete cascade,
  artist_key text not null,           -- nombre normalizado (minúsculas, sin tildes)
  artist_name text not null,
  weight real not null default 1 check (weight > 0),
  primary key (user_id, artist_key)
);
create index if not exists user_artists_key_idx on public.user_artists(artist_key);

create table if not exists public.user_tracks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  track_key text not null,
  title text not null,
  artist_name text not null,
  deezer_id bigint,                   -- para las previews del juego
  cover_url text,
  primary key (user_id, track_key)
);

-- ---------------------------------------------------------------------
-- LIKES (con canción + mensaje), BLOQUEOS, DENUNCIAS
-- ---------------------------------------------------------------------
create table if not exists public.likes (
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user uuid not null references public.profiles(id) on delete cascade,
  song_title text,
  song_artist text,
  song_deezer_id bigint,
  message text check (message is null or char_length(message) <= 200),
  created_at timestamptz not null default now(),
  primary key (from_user, to_user),
  check (from_user <> to_user)
);
create index if not exists likes_to_idx on public.likes(to_user);

create table if not exists public.blocks (
  blocker uuid not null references public.profiles(id) on delete cascade,
  blocked uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);

create table if not exists public.reports (
  id bigserial primary key,
  reporter uuid not null references public.profiles(id) on delete cascade,
  reported uuid not null references public.profiles(id) on delete cascade,
  reason text check (reason is null or char_length(reason) <= 500),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- JUEGO: ADIVINA LA CANCIÓN
-- ---------------------------------------------------------------------
create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  rounds jsonb not null,              -- [{deezer_id, options[], answer}] — answer nunca sale al cliente
  created_at timestamptz not null default now()
);

create table if not exists public.game_scores (
  game_id uuid not null references public.games(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  answers jsonb not null default '[]'::jsonb,
  score int not null default 0,
  finished_at timestamptz,
  primary key (game_id, user_id)
);

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.provinces enable row level security;
alter table public.profiles enable row level security;
alter table public.private_contacts enable row level security;
alter table public.user_artists enable row level security;
alter table public.user_tracks enable row level security;
alter table public.likes enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.games enable row level security;
alter table public.game_scores enable row level security;

drop policy if exists provinces_read on public.provinces;
create policy provinces_read on public.provinces for select using (true);

drop policy if exists profiles_own on public.profiles;
create policy profiles_own on public.profiles for select using (id = auth.uid());

drop policy if exists contacts_own on public.private_contacts;
create policy contacts_own on public.private_contacts for select using (user_id = auth.uid());

drop policy if exists artists_own on public.user_artists;
create policy artists_own on public.user_artists for select using (user_id = auth.uid());

drop policy if exists tracks_own on public.user_tracks;
create policy tracks_own on public.user_tracks for select using (user_id = auth.uid());

drop policy if exists likes_own_read on public.likes;
create policy likes_own_read on public.likes for select using (from_user = auth.uid());
drop policy if exists likes_own_delete on public.likes;
create policy likes_own_delete on public.likes for delete using (from_user = auth.uid());

drop policy if exists blocks_own_read on public.blocks;
create policy blocks_own_read on public.blocks for select using (blocker = auth.uid());
drop policy if exists blocks_own_delete on public.blocks;
create policy blocks_own_delete on public.blocks for delete using (blocker = auth.uid());
-- games, game_scores y reports: sin políticas → solo accesibles vía funciones

-- ---------------------------------------------------------------------
-- FUNCIONES
-- ---------------------------------------------------------------------

-- Crear / actualizar perfil (la fecha de nacimiento no se puede cambiar después)
create or replace function public.save_profile(
  p_display_name text,
  p_birthdate date,
  p_province text,
  p_mode text,
  p_gender text,
  p_looking_for text[],
  p_bio text,
  p_instagram text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_ig text := lower(ltrim(trim(coalesce(p_instagram, '')), '@'));
  v_looking text[] := coalesce(p_looking_for, '{}');
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  if p_birthdate is null or p_birthdate > (current_date - interval '18 years')::date then
    raise exception 'Tienes que ser mayor de 18 años';
  end if;
  if p_mode <> 'amistad' and cardinality(v_looking) = 0 then
    raise exception 'Indica a quién te gustaría conocer para ligar';
  end if;
  if not (v_looking <@ array['hombre', 'mujer', 'no_binario']) then
    raise exception 'Preferencia no válida';
  end if;
  if char_length(trim(coalesce(p_display_name, ''))) not between 2 and 30 then
    raise exception 'El nombre debe tener entre 2 y 30 caracteres';
  end if;
  if not exists (select 1 from provinces where name = p_province) then
    raise exception 'Provincia no válida';
  end if;
  if v_ig !~ '^[a-z0-9._]{1,30}$' then
    raise exception 'Ese usuario de Instagram no es válido';
  end if;

  insert into profiles (id, display_name, birthdate, province, mode, gender, looking_for, bio)
  values (v_uid, trim(p_display_name), p_birthdate, p_province, p_mode, p_gender, v_looking, nullif(trim(p_bio), ''))
  on conflict (id) do update set
    display_name = excluded.display_name,
    province = excluded.province,
    mode = excluded.mode,
    gender = excluded.gender,
    looking_for = excluded.looking_for,
    bio = excluded.bio;

  insert into private_contacts (user_id, instagram) values (v_uid, v_ig)
  on conflict (user_id) do update set instagram = excluded.instagram;
end $$;

-- Sustituir la biblioteca musical del usuario de forma atómica
create or replace function public.replace_library(p_source text, p_artists jsonb, p_tracks jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  if not exists (select 1 from profiles where id = v_uid) then raise exception 'Completa tu perfil primero'; end if;
  if jsonb_typeof(p_artists) <> 'array' or jsonb_array_length(p_artists) < 5 then
    raise exception 'Necesitamos al menos 5 artistas para calcular compatibilidad';
  end if;

  delete from user_artists where user_id = v_uid;
  delete from user_tracks where user_id = v_uid;

  insert into user_artists (user_id, artist_key, artist_name, weight)
  select v_uid, left(a ->> 'key', 200), left(a ->> 'name', 200), greatest(coalesce((a ->> 'weight')::real, 1), 0.01)
  from (select a from jsonb_array_elements(p_artists) a limit 300) s
  where coalesce(a ->> 'key', '') <> '' and coalesce(a ->> 'name', '') <> ''
  on conflict do nothing;

  insert into user_tracks (user_id, track_key, title, artist_name, deezer_id, cover_url)
  select v_uid, left(t ->> 'key', 400), left(t ->> 'title', 300), left(t ->> 'artist', 200),
         nullif(t ->> 'deezer_id', '')::bigint, t ->> 'cover'
  from (select t from jsonb_array_elements(coalesce(p_tracks, '[]'::jsonb)) t limit 500) s
  where coalesce(t ->> 'key', '') <> '' and coalesce(t ->> 'title', '') <> ''
  on conflict do nothing;

  update profiles set music_source = p_source, last_import_at = now() where id = v_uid;
end $$;

-- ¿Hay match mutuo (y sin bloqueos)?
create or replace function public.is_match(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from likes where from_user = a and to_user = b)
     and exists (select 1 from likes where from_user = b and to_user = a)
     and not exists (select 1 from blocks
                     where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;

-- Almas gemelas en tu provincia.
-- Similitud coseno entre vectores de artistas ponderados por rareza (IDF):
-- compartir un grupo minoritario pesa mucho más que compartir a Bad Bunny.
drop function if exists public.find_soulmates(int);
create or replace function public.find_soulmates(p_limit int default 30)
returns table (
  user_id uuid, display_name text, age int, relation text, bio text,
  score int, shared text[], i_liked boolean
)
language sql stable security definer set search_path = public as $$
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
      and not exists (select 1 from blocks b
                      where (b.blocker = me.id and b.blocked = p.id)
                         or (b.blocker = p.id and b.blocked = me.id))
  ),
  valid as (select * from candidates where relation is not null),
  total as (
    select greatest(count(*), 1)::float8 as n from profiles where last_import_at is not null
  ),
  df as (
    select ua.artist_key, count(*)::float8 as n from user_artists ua group by ua.artist_key
  ),
  weighted as (
    select ua.user_id, ua.artist_key, ua.artist_name,
           ua.weight * ln(1 + (select n from total) / df.n) as w
    from user_artists ua
    join df on df.artist_key = ua.artist_key
    where ua.user_id = auth.uid() or ua.user_id in (select id from valid)
  ),
  norms as (
    select weighted.user_id, sqrt(sum(w * w)) as norm from weighted group by weighted.user_id
  ),
  mine as (
    select artist_key, artist_name, w from weighted where weighted.user_id = auth.uid()
  ),
  dots as (
    select o.user_id, sum(o.w * m.w) as dot,
           (array_agg(m.artist_name order by o.w * m.w desc))[1:5] as shared
    from weighted o
    join mine m on m.artist_key = o.artist_key
    where o.user_id <> auth.uid()
    group by o.user_id
  )
  select p.id,
         p.display_name,
         date_part('year', age(p.birthdate))::int,
         v.relation,
         p.bio,
         -- la raíz "estira" el coseno (que suele salir bajo) a una escala más legible
         least(100, round(100 * sqrt(d.dot / nullif(nc.norm * nm.norm, 0))))::int as score,
         d.shared,
         exists (select 1 from likes l where l.from_user = auth.uid() and l.to_user = p.id)
  from dots d
  join profiles p on p.id = d.user_id
  join valid v on v.id = d.user_id
  join norms nc on nc.user_id = d.user_id
  cross join (select norm from norms where norms.user_id = auth.uid()) nm
  order by score desc nulls last
  limit least(greatest(p_limit, 1), 100);
$$;

-- Dar like con una canción y un mensaje. Devuelve true si ya es match mutuo.
create or replace function public.send_like(p_to uuid, p_song_key text, p_message text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_title text; v_artist text; v_deezer bigint;
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  if p_to = v_uid then raise exception 'No puedes darte like a ti mismo'; end if;
  if not exists (select 1 from profiles a join profiles b on a.province = b.province
                 where a.id = v_uid and b.id = p_to) then
    raise exception 'Solo puedes conectar con gente de tu provincia';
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

-- Tus matches mutuos, con Instagram y la canción que te mandaron
create or replace function public.my_matches()
returns table (
  user_id uuid, display_name text, age int, province text, instagram text,
  their_song_title text, their_song_artist text, their_song_deezer_id bigint,
  their_message text, matched_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, date_part('year', age(p.birthdate))::int, p.province, c.instagram,
         l_in.song_title, l_in.song_artist, l_in.song_deezer_id, l_in.message,
         greatest(l_in.created_at, l_out.created_at)
  from likes l_out
  join likes l_in on l_in.from_user = l_out.to_user and l_in.to_user = l_out.from_user
  join profiles p on p.id = l_out.to_user
  left join private_contacts c on c.user_id = p.id
  where l_out.from_user = auth.uid()
    and not exists (select 1 from blocks b
                    where (b.blocker = auth.uid() and b.blocked = p.id)
                       or (b.blocker = p.id and b.blocked = auth.uid()))
  order by 10 desc;
$$;

-- Bloquear (y opcionalmente denunciar). Rompe el match en ambos sentidos.
create or replace function public.block_user(p_user uuid, p_reason text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  if p_user = v_uid then raise exception 'No puedes bloquearte a ti mismo'; end if;
  insert into blocks (blocker, blocked) values (v_uid, p_user) on conflict do nothing;
  delete from likes where (from_user = v_uid and to_user = p_user) or (from_user = p_user and to_user = v_uid);
  if nullif(trim(p_reason), '') is not null then
    insert into reports (reporter, reported, reason) values (v_uid, p_user, left(trim(p_reason), 500));
  end if;
end $$;

-- Crear partida de "adivina la canción" con canciones de los dos
create or replace function public.create_game(p_other uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_rounds jsonb := '[]'::jsonb;
  v_opts jsonb;
  v_answer int;
  v_label text;
  v_game uuid;
  r record;
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  if not public.is_match(v_uid, p_other) then raise exception 'Solo puedes retar a tus matches'; end if;

  for r in
    select * from (
      select distinct on (t.deezer_id) t.deezer_id, t.title, t.artist_name
      from user_tracks t
      where t.user_id in (v_uid, p_other) and t.deezer_id is not null
      order by t.deezer_id
    ) pool
    order by random()
    limit 10
  loop
    v_label := r.title || ' — ' || r.artist_name;

    select jsonb_agg(s.label order by random()) into v_opts
    from (
      select v_label as label
      union all
      (select x.label from (
         select t.title || ' — ' || t.artist_name as label,
                bool_or(t.user_id in (v_uid, p_other)) as from_pair
         from user_tracks t
         where lower(t.title) <> lower(r.title)
         group by 1
       ) x
       order by x.from_pair desc, random()
       limit 3)
    ) s;

    select (e.idx - 1)::int into v_answer
    from jsonb_array_elements_text(v_opts) with ordinality as e(val, idx)
    where e.val = v_label
    limit 1;

    v_rounds := v_rounds || jsonb_build_array(
      jsonb_build_object('deezer_id', r.deezer_id, 'options', v_opts, 'answer', v_answer)
    );
  end loop;

  if jsonb_array_length(v_rounds) < 5 then
    raise exception 'Entre los dos no tenéis suficientes canciones con audio (mínimo 5)';
  end if;

  insert into games (user_a, user_b, created_by, rounds)
  values (least(v_uid, p_other), greatest(v_uid, p_other), v_uid, v_rounds)
  returning id into v_game;

  return v_game;
end $$;

-- Estado de una partida (sin las respuestas correctas de rondas no jugadas)
create or replace function public.get_game(p_game uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  g games;
  v_rival uuid;
  v_mine game_scores;
  v_theirs game_scores;
  v_rounds jsonb;
begin
  select * into g from games where id = p_game;
  if not found or v_uid is null or (v_uid <> g.user_a and v_uid <> g.user_b) then
    raise exception 'Partida no encontrada';
  end if;
  v_rival := case when g.user_a = v_uid then g.user_b else g.user_a end;

  select * into v_mine from game_scores where game_id = p_game and user_id = v_uid;
  select * into v_theirs from game_scores where game_id = p_game and user_id = v_rival;

  select jsonb_agg(x.e - 'answer' order by x.i) into v_rounds
  from jsonb_array_elements(g.rounds) with ordinality as x(e, i);

  return jsonb_build_object(
    'id', g.id,
    'rounds', v_rounds,
    'my_answers', coalesce(v_mine.answers, '[]'::jsonb),
    'my_score', coalesce(v_mine.score, 0),
    'my_finished', v_mine.finished_at is not null,
    'rival_id', v_rival,
    'rival_name', (select display_name from profiles where id = v_rival),
    'rival_score', coalesce(v_theirs.score, 0),
    'rival_finished', v_theirs.finished_at is not null
  );
end $$;

-- Responder una ronda (en orden, sin repetir). p_choice = -1 si se acabó el tiempo.
create or replace function public.answer_round(p_game uuid, p_round int, p_choice int)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  g games;
  v_row game_scores;
  v_answer int;
  v_correct boolean;
  v_total int;
begin
  select * into g from games where id = p_game;
  if not found or v_uid is null or (v_uid <> g.user_a and v_uid <> g.user_b) then
    raise exception 'Partida no encontrada';
  end if;
  v_total := jsonb_array_length(g.rounds);

  insert into game_scores (game_id, user_id) values (p_game, v_uid) on conflict do nothing;
  select * into v_row from game_scores where game_id = p_game and user_id = v_uid for update;

  if v_row.finished_at is not null then raise exception 'Ya has terminado esta partida'; end if;
  if p_round <> jsonb_array_length(v_row.answers) then raise exception 'Ronda fuera de orden'; end if;

  v_answer := (g.rounds -> p_round ->> 'answer')::int;
  v_correct := coalesce(p_choice = v_answer, false);

  update game_scores set
    answers = answers || jsonb_build_array(jsonb_build_object('choice', p_choice, 'answer', v_answer, 'correct', v_correct)),
    score = score + case when v_correct then 1 else 0 end,
    finished_at = case when p_round + 1 >= v_total then now() else null end
  where game_id = p_game and user_id = v_uid
  returning * into v_row;

  return jsonb_build_object(
    'correct', v_correct, 'answer', v_answer,
    'score', v_row.score, 'finished', v_row.finished_at is not null
  );
end $$;

-- Tus partidas
create or replace function public.my_games()
returns table (
  game_id uuid, rival_id uuid, rival_name text, created_at timestamptz,
  my_score int, my_finished boolean, rival_score int, rival_finished boolean, total int
)
language sql stable security definer set search_path = public as $$
  select g.id, r.id, r.display_name, g.created_at,
         coalesce(ms.score, 0), ms.finished_at is not null,
         coalesce(rs.score, 0), rs.finished_at is not null,
         jsonb_array_length(g.rounds)
  from games g
  join profiles r on r.id = case when g.user_a = auth.uid() then g.user_b else g.user_a end
  left join game_scores ms on ms.game_id = g.id and ms.user_id = auth.uid()
  left join game_scores rs on rs.game_id = g.id and rs.user_id = r.id
  where auth.uid() in (g.user_a, g.user_b)
  order by g.created_at desc
  limit 50;
$$;

-- Eliminar la propia cuenta (derecho de supresión, RGPD).
-- Borra el usuario de auth.users y, en cascada, perfil, música, likes,
-- bloqueos, denuncias hechas y partidas.
create or replace function public.delete_my_account()
returns void
language plpgsql security definer set search_path = public, auth as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  delete from auth.users where id = v_uid;
end $$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Permisos: solo usuarios autenticados ejecutan las funciones
revoke execute on function public.save_profile(text, date, text, text, text, text[], text, text) from public, anon;
revoke execute on function public.replace_library(text, jsonb, jsonb) from public, anon;
revoke execute on function public.is_match(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.find_soulmates(int) from public, anon;
revoke execute on function public.send_like(uuid, text, text) from public, anon;
revoke execute on function public.my_matches() from public, anon;
revoke execute on function public.block_user(uuid, text) from public, anon;
revoke execute on function public.create_game(uuid) from public, anon;
revoke execute on function public.get_game(uuid) from public, anon;
revoke execute on function public.answer_round(uuid, int, int) from public, anon;
revoke execute on function public.my_games() from public, anon;

grant execute on function public.save_profile(text, date, text, text, text, text[], text, text) to authenticated;
grant execute on function public.replace_library(text, jsonb, jsonb) to authenticated;
grant execute on function public.find_soulmates(int) to authenticated;
grant execute on function public.send_like(uuid, text, text) to authenticated;
grant execute on function public.my_matches() to authenticated;
grant execute on function public.block_user(uuid, text) to authenticated;
grant execute on function public.create_game(uuid) to authenticated;
grant execute on function public.get_game(uuid) to authenticated;
grant execute on function public.answer_round(uuid, int, int) to authenticated;
grant execute on function public.my_games() to authenticated;


-- =====================================================================
-- 003 — Consentimientos RGPD, exportación de datos, notificaciones push
--        e invitaciones "mide tu sintonía conmigo"
-- Ejecutar en el SQL Editor de Supabase (también incluido en schema.sql)
-- =====================================================================

-- pg_net permite a Postgres hacer peticiones HTTP (para avisar a la Edge Function)
do $$ begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net no disponible: las notificaciones push quedarán desactivadas';
end $$;

-- ---------------------------------------------------------------------
-- CONSENTIMIENTOS
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists terms_accepted_at timestamptz;
-- Consentimiento expreso para tratar las preferencias del modo ligar
-- (revelan orientación sexual: categoría especial del art. 9 RGPD)
alter table public.profiles add column if not exists sensitive_consent_at timestamptz;

drop function if exists public.save_profile(text, date, text, text, text, text[], text, text);

create or replace function public.save_profile(
  p_display_name text,
  p_birthdate date,
  p_province text,
  p_mode text,
  p_gender text,
  p_looking_for text[],
  p_bio text,
  p_instagram text,
  p_accept_terms boolean default false,
  p_sensitive_consent boolean default false
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_ig text := lower(ltrim(trim(coalesce(p_instagram, '')), '@'));
  v_looking text[] := case when p_mode = 'amistad' then '{}'::text[] else coalesce(p_looking_for, '{}') end;
  v_prev profiles;
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  select * into v_prev from profiles where id = v_uid;

  if v_prev.id is null and not coalesce(p_accept_terms, false) then
    raise exception 'Tienes que aceptar las condiciones de uso y la política de privacidad';
  end if;
  if v_prev.id is null and (p_birthdate is null or p_birthdate > (current_date - interval '18 years')::date) then
    raise exception 'Tienes que ser mayor de 18 años';
  end if;
  if p_mode <> 'amistad' and not coalesce(p_sensitive_consent, false) and v_prev.sensitive_consent_at is null then
    raise exception 'Para el modo ligar necesitamos tu consentimiento expreso para usar tus preferencias';
  end if;
  if p_mode <> 'amistad' and cardinality(v_looking) = 0 then
    raise exception 'Indica a quién te gustaría conocer para ligar';
  end if;
  if not (v_looking <@ array['hombre', 'mujer', 'no_binario']) then
    raise exception 'Preferencia no válida';
  end if;
  if char_length(trim(coalesce(p_display_name, ''))) not between 2 and 30 then
    raise exception 'El nombre debe tener entre 2 y 30 caracteres';
  end if;
  if not exists (select 1 from provinces where name = p_province) then
    raise exception 'Provincia no válida';
  end if;
  if v_ig !~ '^[a-z0-9._]{1,30}$' then
    raise exception 'Ese usuario de Instagram no es válido';
  end if;

  insert into profiles (id, display_name, birthdate, province, mode, gender, looking_for, bio,
                        terms_accepted_at, sensitive_consent_at)
  values (v_uid, trim(p_display_name), p_birthdate, p_province, p_mode, p_gender, v_looking, nullif(trim(p_bio), ''),
          now(), case when p_mode <> 'amistad' then now() end)
  on conflict (id) do update set
    display_name = excluded.display_name,
    province = excluded.province,
    mode = excluded.mode,
    gender = excluded.gender,
    looking_for = excluded.looking_for,
    bio = excluded.bio,
    terms_accepted_at = coalesce(profiles.terms_accepted_at, case when p_accept_terms then now() end),
    -- pasar a "amistad" retira el consentimiento y borra las preferencias
    sensitive_consent_at = case when excluded.mode = 'amistad' then null
                                else coalesce(profiles.sensitive_consent_at, now()) end;

  insert into private_contacts (user_id, instagram) values (v_uid, v_ig)
  on conflict (user_id) do update set instagram = excluded.instagram;
end $$;

-- Para usuarios que ya existían antes de los consentimientos
create or replace function public.give_consent(p_terms boolean, p_sensitive boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  if not coalesce(p_terms, false) then
    raise exception 'Necesitamos que aceptes las condiciones y la política de privacidad para seguir';
  end if;
  update profiles set
    terms_accepted_at = coalesce(terms_accepted_at, now()),
    sensitive_consent_at = case when p_sensitive then coalesce(sensitive_consent_at, now()) else null end,
    mode = case when p_sensitive then mode else 'amistad' end,
    looking_for = case when p_sensitive then looking_for else '{}'::text[] end
  where id = v_uid;
end $$;

-- ---------------------------------------------------------------------
-- EXPORTAR MIS DATOS (derecho de acceso y portabilidad)
-- ---------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  return jsonb_build_object(
    'exportado_el', now(),
    'perfil', (select to_jsonb(p) from profiles p where id = v_uid),
    'instagram', (select instagram from private_contacts where user_id = v_uid),
    'artistas', (select coalesce(jsonb_agg(jsonb_build_object('artista', artist_name, 'peso', weight) order by weight desc), '[]')
                 from user_artists where user_id = v_uid),
    'canciones', (select coalesce(jsonb_agg(jsonb_build_object('titulo', title, 'artista', artist_name)), '[]')
                  from user_tracks where user_id = v_uid),
    'likes_enviados', (select coalesce(jsonb_agg(jsonb_build_object('a', p.display_name, 'cancion', l.song_title,
                         'artista', l.song_artist, 'mensaje', l.message, 'fecha', l.created_at)), '[]')
                       from likes l join profiles p on p.id = l.to_user where l.from_user = v_uid),
    'bloqueos_hechos', (select count(*) from blocks where blocker = v_uid),
    'denuncias_hechas', (select coalesce(jsonb_agg(jsonb_build_object('motivo', reason, 'fecha', created_at)), '[]')
                         from reports where reporter = v_uid),
    'partidas', (select coalesce(jsonb_agg(jsonb_build_object('aciertos', score, 'terminada', finished_at)), '[]')
                 from game_scores where user_id = v_uid),
    'dispositivos_con_avisos', (select count(*) from push_subscriptions where user_id = v_uid)
  );
end $$;

-- ---------------------------------------------------------------------
-- NOTIFICACIONES PUSH
-- ---------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%' and char_length(endpoint) < 1000),
  user_id uuid not null references public.profiles(id) on delete cascade,
  p256dh text not null check (char_length(p256dh) < 200),
  auth text not null check (char_length(auth) < 100),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_own_read on public.push_subscriptions;
create policy push_own_read on public.push_subscriptions for select using (user_id = auth.uid());
drop policy if exists push_own_delete on public.push_subscriptions;
create policy push_own_delete on public.push_subscriptions for delete using (user_id = auth.uid());

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  insert into push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, v_uid, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
  -- máximo 5 dispositivos por persona: se quitan los más antiguos
  delete from push_subscriptions where endpoint in (
    select endpoint from push_subscriptions where user_id = v_uid order by created_at desc offset 5
  );
end $$;

-- Configuración privada: esquema no expuesto por la API, solo para el servidor
create schema if not exists private;
revoke all on schema private from public;
do $$ begin
  execute 'revoke all on schema private from anon, authenticated';
exception when others then null;
end $$;

create table if not exists private.settings (
  key text primary key,
  value text not null
);
-- Secreto que comparten la base de datos y la Edge Function. Se genera aquí:
-- nadie tiene que copiarlo ni pegarlo.
insert into private.settings (key, value)
values ('notify_secret', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;
insert into private.settings (key, value)
values ('push_url', 'https://pxkmknhjvpjbhttndbms.supabase.co/functions/v1/push')
on conflict (key) do update set value = excluded.value;

create or replace function public.get_private_setting(p_key text)
returns text
language sql stable security definer set search_path = private as $$
  select value from private.settings where key = p_key;
$$;

create or replace function public.init_private_setting(p_key text, p_value text)
returns text
language plpgsql security definer set search_path = private as $$
begin
  insert into private.settings (key, value) values (p_key, p_value) on conflict (key) do nothing;
  return (select value from private.settings where key = p_key);
end $$;

-- Envía un aviso a todos los dispositivos de un usuario (vía Edge Function).
-- Nunca debe romper la operación que lo dispara: los errores solo se registran.
create or replace function private.notify(p_user uuid, p_payload jsonb)
returns void
language plpgsql security definer set search_path = public, private as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from push_subscriptions where user_id = p_user) then return; end if;
  select value into v_url from private.settings where key = 'push_url';
  select value into v_secret from private.settings where key = 'notify_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('user_id', p_user) || p_payload,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', v_secret)
  );
exception when others then
  raise warning '[sintonia] aviso push no enviado: %', sqlerrm;
end $$;

create or replace function private.on_like_inserted()
returns trigger
language plpgsql security definer set search_path = public, private as $$
declare v_name text;
begin
  select display_name into v_name from profiles where id = new.from_user;
  if exists (select 1 from likes where from_user = new.to_user and to_user = new.from_user) then
    perform private.notify(new.to_user, jsonb_build_object(
      'title', '¡Estáis en sintonía!',
      'body', v_name || ' también quiere conocerte. Ya podéis ver vuestro Instagram.',
      'url', '/matches', 'tag', 'match-' || new.from_user));
  else
    -- No revelamos quién: el like solo se descubre si hay match
    perform private.notify(new.to_user, jsonb_build_object(
      'title', 'Alguien quiere conocerte',
      'body', 'Una persona con sintonía contigo te ha dedicado una canción. Dedícale tú otra para ver si hay match.',
      'url', '/', 'tag', 'like'));
  end if;
  return new;
end $$;

drop trigger if exists likes_notify on public.likes;
create trigger likes_notify after insert on public.likes
  for each row execute function private.on_like_inserted();

create or replace function private.on_game_created()
returns trigger
language plpgsql security definer set search_path = public, private as $$
declare
  v_name text;
  v_other uuid := case when new.created_by = new.user_a then new.user_b else new.user_a end;
begin
  select display_name into v_name from profiles where id = new.created_by;
  perform private.notify(v_other, jsonb_build_object(
    'title', v_name || ' te ha retado',
    'body', '¿Cuántas canciones de vuestra música aciertas?',
    'url', '/juego/' || new.id, 'tag', 'game-' || new.id));
  return new;
end $$;

drop trigger if exists games_notify on public.games;
create trigger games_notify after insert on public.games
  for each row execute function private.on_game_created();

-- ---------------------------------------------------------------------
-- INVITACIONES: "mide tu sintonía conmigo"
-- ---------------------------------------------------------------------
create or replace function public.gen_invite_code()
returns text
language sql volatile as $$
  select substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
$$;

alter table public.profiles add column if not exists invite_code text;
alter table public.profiles alter column invite_code set default public.gen_invite_code();
update public.profiles set invite_code = public.gen_invite_code() where invite_code is null;
create unique index if not exists profiles_invite_code_idx on public.profiles(invite_code);

-- Quién llegó por el enlace de quién: permite conectar aunque viváis en provincias distintas
create table if not exists public.invite_links (
  inviter uuid not null references public.profiles(id) on delete cascade,
  invitee uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (inviter, invitee),
  check (inviter <> invitee)
);
alter table public.invite_links enable row level security;

-- Datos mínimos públicos de un enlace (para la portada antes de registrarse)
create or replace function public.get_invite(p_code text)
returns table (display_name text, province text)
language sql stable security definer set search_path = public as $$
  select display_name, province from profiles
  where invite_code = lower(trim(p_code)) and last_import_at is not null;
$$;

-- Sintonía entre dos personas concretas (misma fórmula que find_soulmates)
drop function if exists public.pair_similarity(uuid, uuid);
create or replace function public.pair_similarity(a uuid, b uuid)
returns table (score int, shared text[])
language sql stable security definer set search_path = public as $$
  with total as (
    select greatest(count(*), 1)::float8 as n from profiles where last_import_at is not null
  ),
  df as (
    select ua.artist_key, count(*)::float8 as n from user_artists ua
    where ua.artist_key in (select artist_key from user_artists where user_id in (a, b))
    group by ua.artist_key
  ),
  w as (
    select ua.user_id, ua.artist_key, ua.artist_name,
           ua.weight * ln(1 + (select n from total) / df.n) as w
    from user_artists ua join df on df.artist_key = ua.artist_key
    where ua.user_id in (a, b)
  ),
  na as (select sqrt(sum(w.w * w.w)) as n from w where w.user_id = a),
  nb as (select sqrt(sum(w.w * w.w)) as n from w where w.user_id = b),
  d as (
    select sum(x.w * y.w) as dot,
           (array_agg(x.artist_name order by x.w * y.w desc))[1:5] as shared
    from w x join w y on x.artist_key = y.artist_key and x.user_id = a and y.user_id = b
  )
  select coalesce(least(100, round(100 * sqrt(d.dot / nullif(na.n * nb.n, 0))))::int, 0),
         coalesce(d.shared, '{}'::text[])
  from d, na, nb;
$$;

create or replace function public.compare_with_invite(p_code text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_other profiles;
  v_me profiles;
  r record;
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  select * into v_other from profiles where invite_code = lower(trim(p_code));
  if v_other.id is null then raise exception 'Ese enlace no existe o ya no está activo'; end if;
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
    'i_liked', exists (select 1 from likes where from_user = v_uid and to_user = v_other.id)
  );
end $$;

-- send_like: ahora también se puede conectar con quien te invitó (o invitaste)
create or replace function public.send_like(p_to uuid, p_song_key text, p_message text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_title text; v_artist text; v_deezer bigint;
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  if p_to = v_uid then raise exception 'No puedes darte like a ti mismo'; end if;
  if not exists (select 1 from profiles a join profiles b on a.province = b.province
                 where a.id = v_uid and b.id = p_to)
     and not exists (select 1 from invite_links
                     where (inviter = v_uid and invitee = p_to) or (inviter = p_to and invitee = v_uid)) then
    raise exception 'Solo puedes conectar con gente de tu provincia o que te haya invitado';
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

-- ---------------------------------------------------------------------
-- PERMISOS
-- ---------------------------------------------------------------------
revoke execute on function public.save_profile(text, date, text, text, text, text[], text, text, boolean, boolean) from public, anon;
grant execute on function public.save_profile(text, date, text, text, text, text[], text, text, boolean, boolean) to authenticated;

revoke execute on function public.give_consent(boolean, boolean) from public, anon;
grant execute on function public.give_consent(boolean, boolean) to authenticated;

revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

revoke execute on function public.get_private_setting(text) from public, anon, authenticated;
revoke execute on function public.init_private_setting(text, text) from public, anon, authenticated;
do $$ begin
  execute 'grant execute on function public.get_private_setting(text) to service_role';
  execute 'grant execute on function public.init_private_setting(text, text) to service_role';
exception when others then null;
end $$;

revoke execute on function public.pair_similarity(uuid, uuid) from public, anon, authenticated;

revoke execute on function public.get_invite(text) from public;
grant execute on function public.get_invite(text) to anon, authenticated;

revoke execute on function public.compare_with_invite(text) from public, anon;
grant execute on function public.compare_with_invite(text) to authenticated;

revoke execute on function public.send_like(uuid, text, text) from public, anon;
grant execute on function public.send_like(uuid, text, text) to authenticated;

revoke execute on function public.gen_invite_code() from public, anon, authenticated;


-- =====================================================================
-- 004 — Moderación: administradores, estado de denuncias y suspensiones
-- Ejecutar en el SQL Editor de Supabase (también incluido en schema.sql)
-- =====================================================================

alter table public.profiles add column if not exists suspended_at timestamptz;
alter table public.profiles add column if not exists suspension_reason text;

alter table public.reports add column if not exists status text not null default 'open';
do $$ begin
  alter table public.reports add constraint reports_status_check check (status in ('open', 'dismissed', 'actioned'));
exception when duplicate_object then null;
end $$;
alter table public.reports add column if not exists resolved_at timestamptz;
alter table public.reports add column if not exists resolved_by uuid references public.profiles(id) on delete set null;
alter table public.reports add column if not exists resolution_note text check (resolution_note is null or char_length(resolution_note) <= 500);
create index if not exists reports_status_idx on public.reports(status, created_at desc);

-- Administradores (se dan de alta a mano con SQL, nunca desde la app)
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

create or replace function private.assert_admin()
returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from admins where user_id = auth.uid()) then
    raise exception 'Solo para moderación';
  end if;
end $$;

-- Métricas generales
create or replace function public.admin_stats()
returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
begin
  perform private.assert_admin();
  return jsonb_build_object(
    'usuarios', (select count(*) from profiles),
    'con_musica', (select count(*) from profiles where last_import_at is not null),
    'nuevos_7d', (select count(*) from profiles where created_at > now() - interval '7 days'),
    'likes_24h', (select count(*) from likes where created_at > now() - interval '1 day'),
    'matches', (select count(*) from likes a join likes b on a.from_user = b.to_user and a.to_user = b.from_user where a.from_user < a.to_user),
    'partidas', (select count(*) from games),
    'con_avisos', (select count(distinct user_id) from push_subscriptions),
    'denuncias_abiertas', (select count(*) from reports where status = 'open'),
    'suspendidos', (select count(*) from profiles where suspended_at is not null),
    'por_provincia', (select coalesce(jsonb_agg(jsonb_build_object('provincia', province, 'n', n) order by n desc), '[]')
                      from (select province, count(*) n from profiles group by province order by n desc limit 8) t)
  );
end $$;

-- Denuncias con el contexto necesario para decidir
create or replace function public.admin_reports(p_status text default 'open')
returns table (
  id bigint, reason text, created_at timestamptz, status text, resolution_note text,
  reporter_name text,
  reported_id uuid, reported_name text, reported_age int, reported_province text,
  reported_bio text, reported_instagram text, reported_suspended boolean,
  reports_against bigint
)
language plpgsql stable security definer set search_path = public, private as $$
begin
  perform private.assert_admin();
  return query
  select r.id, r.reason, r.created_at, r.status, r.resolution_note,
         rp.display_name,
         p.id, p.display_name, date_part('year', age(p.birthdate))::int, p.province,
         p.bio, c.instagram, p.suspended_at is not null,
         (select count(*) from reports x where x.reported = p.id)
  from reports r
  join profiles p on p.id = r.reported
  left join profiles rp on rp.id = r.reporter
  left join private_contacts c on c.user_id = p.id
  where p_status = 'all' or r.status = p_status
  order by r.created_at desc
  limit 200;
end $$;

create or replace function public.admin_resolve_report(p_id bigint, p_status text, p_note text default null)
returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform private.assert_admin();
  if p_status not in ('dismissed', 'actioned', 'open') then raise exception 'Estado no válido'; end if;
  update reports set status = p_status,
    resolved_at = case when p_status = 'open' then null else now() end,
    resolved_by = case when p_status = 'open' then null else auth.uid() end,
    resolution_note = nullif(trim(p_note), '')
  where id = p_id;
end $$;

-- Suspender: deja de aparecer, no puede dar likes y sus matches dejan de ver su Instagram
create or replace function public.admin_suspend(p_user uuid, p_reason text)
returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform private.assert_admin();
  if p_user = auth.uid() then raise exception 'No puedes suspenderte a ti mismo'; end if;
  update profiles set suspended_at = now(), suspension_reason = nullif(trim(p_reason), '') where id = p_user;
  update reports set status = 'actioned', resolved_at = now(), resolved_by = auth.uid()
  where reported = p_user and status = 'open';
  delete from push_subscriptions where user_id = p_user;
end $$;

create or replace function public.admin_unsuspend(p_user uuid)
returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform private.assert_admin();
  update profiles set suspended_at = null, suspension_reason = null where id = p_user;
end $$;

create or replace function public.admin_delete_user(p_user uuid)
returns void
language plpgsql security definer set search_path = public, auth, private as $$
begin
  perform private.assert_admin();
  if p_user = auth.uid() then raise exception 'Para borrar tu cuenta usa Tu perfil'; end if;
  delete from auth.users where id = p_user;
end $$;

-- ---------------------------------------------------------------------
-- Las cuentas suspendidas desaparecen de todas partes
-- ---------------------------------------------------------------------
drop function if exists public.find_soulmates(int);
create or replace function public.find_soulmates(p_limit int default 30)
returns table (
  user_id uuid, display_name text, age int, relation text, bio text,
  score int, shared text[], i_liked boolean
)
language sql stable security definer set search_path = public as $$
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
      and not exists (select 1 from blocks b
                      where (b.blocker = me.id and b.blocked = p.id)
                         or (b.blocker = p.id and b.blocked = me.id))
  ),
  valid as (select * from candidates where relation is not null),
  total as (
    select greatest(count(*), 1)::float8 as n from profiles where last_import_at is not null
  ),
  df as (
    select ua.artist_key, count(*)::float8 as n from user_artists ua group by ua.artist_key
  ),
  weighted as (
    select ua.user_id, ua.artist_key, ua.artist_name,
           ua.weight * ln(1 + (select n from total) / df.n) as w
    from user_artists ua
    join df on df.artist_key = ua.artist_key
    where ua.user_id = auth.uid() or ua.user_id in (select id from valid)
  ),
  norms as (
    select weighted.user_id, sqrt(sum(w * w)) as norm from weighted group by weighted.user_id
  ),
  mine as (
    select artist_key, artist_name, w from weighted where weighted.user_id = auth.uid()
  ),
  dots as (
    select o.user_id, sum(o.w * m.w) as dot,
           (array_agg(m.artist_name order by o.w * m.w desc))[1:5] as shared
    from weighted o
    join mine m on m.artist_key = o.artist_key
    where o.user_id <> auth.uid()
    group by o.user_id
  )
  select p.id,
         p.display_name,
         date_part('year', age(p.birthdate))::int,
         v.relation,
         p.bio,
         -- la raíz "estira" el coseno (que suele salir bajo) a una escala más legible
         least(100, round(100 * sqrt(d.dot / nullif(nc.norm * nm.norm, 0))))::int as score,
         d.shared,
         exists (select 1 from likes l where l.from_user = auth.uid() and l.to_user = p.id)
  from dots d
  join profiles p on p.id = d.user_id
  join valid v on v.id = d.user_id
  join norms nc on nc.user_id = d.user_id
  cross join (select norm from norms where norms.user_id = auth.uid()) nm
  order by score desc nulls last
  limit least(greatest(p_limit, 1), 100);
$$;


create or replace function public.my_matches()
returns table (
  user_id uuid, display_name text, age int, province text, instagram text,
  their_song_title text, their_song_artist text, their_song_deezer_id bigint,
  their_message text, matched_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, date_part('year', age(p.birthdate))::int, p.province, c.instagram,
         l_in.song_title, l_in.song_artist, l_in.song_deezer_id, l_in.message,
         greatest(l_in.created_at, l_out.created_at)
  from likes l_out
  join likes l_in on l_in.from_user = l_out.to_user and l_in.to_user = l_out.from_user
  join profiles p on p.id = l_out.to_user
  left join private_contacts c on c.user_id = p.id
  where l_out.from_user = auth.uid()
    and p.suspended_at is null
    and not exists (select 1 from blocks b
                    where (b.blocker = auth.uid() and b.blocked = p.id)
                       or (b.blocker = p.id and b.blocked = auth.uid()))
  order by 10 desc;
$$;


create or replace function public.is_match(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from likes where from_user = a and to_user = b)
     and exists (select 1 from likes where from_user = b and to_user = a)
     and not exists (select 1 from profiles where id in (a, b) and suspended_at is not null)
     and not exists (select 1 from blocks
                     where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;


create or replace function public.get_invite(p_code text)
returns table (display_name text, province text)
language sql stable security definer set search_path = public as $$
  select display_name, province from profiles
  where invite_code = lower(trim(p_code)) and last_import_at is not null and suspended_at is null;
$$;


create or replace function public.compare_with_invite(p_code text)
returns jsonb
language plpgsql security definer set search_path = public as $$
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
    'i_liked', exists (select 1 from likes where from_user = v_uid and to_user = v_other.id)
  );
end $$;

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
  if not exists (select 1 from profiles a join profiles b on a.province = b.province
                 where a.id = v_uid and b.id = p_to)
     and not exists (select 1 from invite_links
                     where (inviter = v_uid and invitee = p_to) or (inviter = p_to and invitee = v_uid)) then
    raise exception 'Solo puedes conectar con gente de tu provincia o que te haya invitado';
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
-- ---------------------------------------------------------------------
-- PERMISOS
-- ---------------------------------------------------------------------
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
revoke execute on function private.assert_admin() from public;
revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;
revoke execute on function public.admin_reports(text) from public, anon;
grant execute on function public.admin_reports(text) to authenticated;
revoke execute on function public.admin_resolve_report(bigint, text, text) from public, anon;
grant execute on function public.admin_resolve_report(bigint, text, text) to authenticated;
revoke execute on function public.admin_suspend(uuid, text) from public, anon;
grant execute on function public.admin_suspend(uuid, text) to authenticated;
revoke execute on function public.admin_unsuspend(uuid) from public, anon;
grant execute on function public.admin_unsuspend(uuid) to authenticated;
revoke execute on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- Para darte de alta como administrador (ejecutar una vez, con tu email):
-- insert into public.admins (user_id) select id from auth.users where email = 'tu@email.com';


-- =====================================================================
-- 005 — Usuarios de demostración
-- Los perfiles con is_demo = true solo los ven los administradores (y otros demo).
-- Se borran todos de golpe con admin_purge_demo() o desde el panel de moderación.
-- =====================================================================

alter table public.profiles add column if not exists is_demo boolean not null default false;
create index if not exists profiles_demo_idx on public.profiles(is_demo) where is_demo;

drop function if exists public.find_soulmates(int);
create or replace function public.find_soulmates(p_limit int default 30)
returns table (
  user_id uuid, display_name text, age int, relation text, bio text,
  score int, shared text[], i_liked boolean
)
language sql stable security definer set search_path = public as $$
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
      -- los perfiles de demo solo los ven otros perfiles demo y los administradores
      and (not p.is_demo or me.is_demo or exists (select 1 from admins ad where ad.user_id = me.id))
      and not exists (select 1 from blocks b
                      where (b.blocker = me.id and b.blocked = p.id)
                         or (b.blocker = p.id and b.blocked = me.id))
  ),
  valid as (select * from candidates where relation is not null),
  total as (
    select greatest(count(*), 1)::float8 as n from profiles where last_import_at is not null
  ),
  df as (
    select ua.artist_key, count(*)::float8 as n from user_artists ua group by ua.artist_key
  ),
  weighted as (
    select ua.user_id, ua.artist_key, ua.artist_name,
           ua.weight * ln(1 + (select n from total) / df.n) as w
    from user_artists ua
    join df on df.artist_key = ua.artist_key
    where ua.user_id = auth.uid() or ua.user_id in (select id from valid)
  ),
  norms as (
    select weighted.user_id, sqrt(sum(w * w)) as norm from weighted group by weighted.user_id
  ),
  mine as (
    select artist_key, artist_name, w from weighted where weighted.user_id = auth.uid()
  ),
  dots as (
    select o.user_id, sum(o.w * m.w) as dot,
           (array_agg(m.artist_name order by o.w * m.w desc))[1:5] as shared
    from weighted o
    join mine m on m.artist_key = o.artist_key
    where o.user_id <> auth.uid()
    group by o.user_id
  )
  select p.id,
         p.display_name,
         date_part('year', age(p.birthdate))::int,
         v.relation,
         p.bio,
         -- la raíz "estira" el coseno (que suele salir bajo) a una escala más legible
         least(100, round(100 * sqrt(d.dot / nullif(nc.norm * nm.norm, 0))))::int as score,
         d.shared,
         exists (select 1 from likes l where l.from_user = auth.uid() and l.to_user = p.id)
  from dots d
  join profiles p on p.id = d.user_id
  join valid v on v.id = d.user_id
  join norms nc on nc.user_id = d.user_id
  cross join (select norm from norms where norms.user_id = auth.uid()) nm
  order by score desc nulls last
  limit least(greatest(p_limit, 1), 100);
$$;


create or replace function public.admin_stats()
returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
begin
  perform private.assert_admin();
  return jsonb_build_object(
    'usuarios', (select count(*) from profiles),
    'demo', (select count(*) from profiles where is_demo),
    'con_musica', (select count(*) from profiles where last_import_at is not null),
    'nuevos_7d', (select count(*) from profiles where created_at > now() - interval '7 days'),
    'likes_24h', (select count(*) from likes where created_at > now() - interval '1 day'),
    'matches', (select count(*) from likes a join likes b on a.from_user = b.to_user and a.to_user = b.from_user where a.from_user < a.to_user),
    'partidas', (select count(*) from games),
    'con_avisos', (select count(distinct user_id) from push_subscriptions),
    'denuncias_abiertas', (select count(*) from reports where status = 'open'),
    'suspendidos', (select count(*) from profiles where suspended_at is not null),
    'por_provincia', (select coalesce(jsonb_agg(jsonb_build_object('provincia', province, 'n', n) order by n desc), '[]')
                      from (select province, count(*) n from profiles group by province order by n desc limit 8) t)
  );
end $$;

create or replace function public.admin_purge_demo()
returns int
language plpgsql security definer set search_path = public, auth, private as $$
declare v_n int;
begin
  perform private.assert_admin();
  with gone as (
    delete from auth.users where id in (select id from profiles where is_demo) returning 1
  ) select count(*) into v_n from gone;
  return v_n;
end $$;

revoke execute on function public.admin_purge_demo() from public, anon;
grant execute on function public.admin_purge_demo() to authenticated;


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


-- =====================================================================
-- 007 — Calibración del porcentaje de sintonía
--
-- La sintonía bruta (√coseno × 100) depende de cuánta música tenga cada uno:
-- con bibliotecas grandes sale baja aunque la afinidad sea alta. Para que el
-- número se entienda, se muestra como PERCENTIL: "91 %" = más sintonía que el
-- 91 % de las parejas que comparten algo. El orden del ranking no cambia.
--
-- La distribución se recalcula como mucho cada 6 h (lo llama el cron diario)
-- sobre una muestra de hasta 300 personas y todas sus parejas.
-- Con menos de 30 parejas comparables se muestra la sintonía bruta.
-- =====================================================================

create table if not exists private.calibration (
  raw int primary key check (raw between 0 and 100),
  pct int not null check (pct between 0 and 100)
);
create table if not exists private.calibration_meta (
  id int primary key default 1 check (id = 1),
  refreshed_at timestamptz,
  pairs int
);
alter table private.calibration enable row level security;
alter table private.calibration_meta enable row level security;

create or replace function private.calibrated(p_raw int)
returns int
language sql stable security definer set search_path = private as $$
  select case when p_raw is null then null
              else coalesce((select pct from private.calibration where raw = p_raw), p_raw) end;
$$;

create or replace function public.refresh_calibration(p_force boolean default false)
returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare
  v_last timestamptz;
  v_pairs int;
  v_claims text := nullif(current_setting('request.jwt.claims', true), '');
  -- Forzar solo desde moderación o desde una conexión directa (editor SQL); nunca desde la API pública
  v_force boolean := coalesce(p_force, false) and (
    v_claims is null or exists (select 1 from admins where user_id = auth.uid())
  );
begin
  select refreshed_at into v_last from private.calibration_meta where id = 1;
  if not v_force and v_last is not null and v_last > now() - interval '6 hours' then
    return jsonb_build_object('skipped', true, 'reason', 'reciente', 'refreshed_at', v_last);
  end if;

  drop table if exists pg_temp._cal_raw;
  create temp table _cal_raw on commit drop as
  with sample as (
    select id from profiles where last_import_at is not null and suspended_at is null order by random() limit 300
  ),
  fw as (select * from private.feature_weights(array(select id from sample))),
  norms as (select fw.user_id, sqrt(sum(fw.w * fw.w)) as n from fw group by fw.user_id),
  dots as (
    select x.user_id as a, y.user_id as b, sum(x.w * y.w) as dot
    from fw x join fw y on x.fkey = y.fkey and x.user_id < y.user_id
    group by 1, 2
  )
  select least(100, round(100 * sqrt(d.dot / nullif(na.n * nb.n, 0))))::int as raw
  from dots d join norms na on na.user_id = d.a join norms nb on nb.user_id = d.b;

  select count(*) into v_pairs from _cal_raw where raw is not null;
  if v_pairs < 30 then
    delete from private.calibration;
    insert into private.calibration_meta (id, refreshed_at, pairs) values (1, now(), v_pairs)
    on conflict (id) do update set refreshed_at = excluded.refreshed_at, pairs = excluded.pairs;
    return jsonb_build_object('skipped', true, 'reason', 'pocas parejas', 'pairs', v_pairs);
  end if;

  delete from private.calibration;
  -- Percentil de rango medio: (menores + la mitad de los empates) / total, acotado a 1–99
  insert into private.calibration (raw, pct)
  select g.raw,
         greatest(1, least(99, round(100.0 * (
           (select count(*) from _cal_raw r where r.raw < g.raw) +
           0.5 * (select count(*) from _cal_raw r where r.raw = g.raw)
         ) / v_pairs)))::int
  from generate_series(0, 100) as g(raw);

  insert into private.calibration_meta (id, refreshed_at, pairs) values (1, now(), v_pairs)
  on conflict (id) do update set refreshed_at = excluded.refreshed_at, pairs = excluded.pairs;
  return jsonb_build_object('pairs', v_pairs);
end $$;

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
    -- raw: sintonía bruta (ordena); score: percentil calibrado (se muestra)
    select d.*, least(100, round(100 * sqrt(d.dot / nullif(nc.norm * nm.norm, 0))))::int as raw
    from dots d
    join norms nc on nc.user_id = d.user_id
    cross join (select norm from norms where norms.user_id = auth.uid()) nm
    order by raw desc nulls last
    limit least(greatest(p_limit, 1), 100)
  )
  select p.id, p.display_name, date_part('year', age(p.birthdate))::int, v.relation, p.bio,
         private.calibrated(r.raw),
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
  order by r.raw desc nulls last, p.display_name;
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
    'score', private.calibrated(r.score),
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
revoke execute on function private.calibrated(int) from public;
revoke execute on function public.find_soulmates(int) from public, anon;
grant execute on function public.find_soulmates(int) to authenticated;
revoke execute on function public.compare_with_invite(text) from public, anon;
grant execute on function public.compare_with_invite(text) to authenticated;
-- La puede llamar el cron con la clave pública: como mucho recalcula cada 6 h
revoke execute on function public.refresh_calibration(boolean) from public;
grant execute on function public.refresh_calibration(boolean) to anon, authenticated;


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


-- =====================================================================
-- 009 — Preparar el lanzamiento
--  · province_stats(): cuánta gente con música hay en tu provincia y qué
--    número eres, para animar a invitar mientras la provincia está vacía.
--  · admin_funnel(): embudo y actividad diaria (sin contar la demo).
-- =====================================================================

create or replace function public.province_stats()
returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select * from profiles where id = auth.uid()),
  members as (
    select p.id, p.created_at
    from profiles p, me
    where p.province = me.province
      and p.last_import_at is not null
      and p.suspended_at is null
      and (not p.is_demo or me.is_demo or exists (select 1 from admins ad where ad.user_id = me.id))
  )
  select case when (select id from me) is null then null else jsonb_build_object(
    'province', (select province from me),
    'members', (select count(*) from members),
    -- tu número de llegada (contando a todos, aunque aún no tengas música)
    'position', (select count(*) from members m, me where m.created_at < me.created_at or m.id = me.id),
    'goal', 10
  ) end;
$$;

create or replace function public.admin_funnel(p_days int default 14)
returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare
  v_days int := least(greatest(coalesce(p_days, 14), 1), 90);
  v_from date;
begin
  perform private.assert_admin();
  v_from := current_date - (v_days - 1);
  return jsonb_build_object(
    'embudo', (
      with real as (select id from profiles where not is_demo)
      select jsonb_build_object(
        'registrados', (select count(*) from real),
        'con_musica', (select count(*) from profiles where not is_demo and last_import_at is not null),
        'dieron_like', (select count(distinct l.from_user) from likes l join real r on r.id = l.from_user),
        'con_match', (select count(distinct a.from_user) from likes a
                       join likes b on b.from_user = a.to_user and b.to_user = a.from_user
                       join real r on r.id = a.from_user),
        'jugaron', (select count(distinct s.user_id) from game_scores s join real r on r.id = s.user_id
                     where s.finished_at is not null)
      )
    ),
    'dias', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'dia', d,
        'registros', (select count(*) from profiles where not is_demo and created_at::date = d),
        'likes', (select count(*) from likes l join profiles p on p.id = l.from_user
                   where not p.is_demo and l.created_at::date = d),
        -- un match cuenta el día en que llega el segundo like
        'matches', (select count(*) from likes a
                     join likes b on b.from_user = a.to_user and b.to_user = a.from_user and b.created_at < a.created_at
                     join profiles p on p.id = a.from_user
                     where not p.is_demo and a.created_at::date = d),
        'partidas', (select count(*) from games g join profiles p on p.id = g.created_by
                      where not p.is_demo and g.created_at::date = d)
      ) order by d), '[]'::jsonb)
      from generate_series(v_from, current_date, interval '1 day') as g(d0), lateral (select d0::date as d) x
    )
  );
end $$;

revoke execute on function public.province_stats() from public, anon;
grant execute on function public.province_stats() to authenticated;
revoke execute on function public.admin_funnel(int) from public, anon;
grant execute on function public.admin_funnel(int) to authenticated;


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
