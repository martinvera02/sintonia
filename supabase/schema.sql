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
