"""Genera supabase/seed/demo.sql: 100 usuarios demo con actividad realista.

Toda la actividad se crea llamando a las funciones reales de la app (save_profile,
replace_library, send_like, create_game, answer_round, block_user) "como" cada usuario,
así la demo prueba el sistema de verdad.
"""
import json, math, random, unicodedata, uuid, datetime as dt
from clusters import CLUSTERS

random.seed(2026)
DEEZER = json.load(open('deezer.json'))
MARTIN = 'aaf02ee3-7795-42d4-b219-dd92badb307d'
NS = uuid.UUID('5d1b7f3e-0000-4000-8000-000000000000')

def norm(s):
    s = unicodedata.normalize('NFD', s.lower())
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return ' '.join(s.split())

def q(s):  # literal SQL
    if s is None: return 'null'
    return "'" + str(s).replace("'", "''") + "'"

# ---------------------------------------------------------------- personas
MUJERES = ['Lucía','María','Paula','Sara','Carmen','Laura','Irene','Marta','Andrea','Claudia','Nerea','Alba','Julia','Elena','Noelia','Cristina','Inés','Rocío','Patricia','Blanca','Celia','Lorena','Ainhoa','Miriam','Raquel','Silvia','Eva','Natalia','Aitana','Carla','Sofía','Vega','Olivia','Martina','Lola','Ángela','Beatriz','Leire','Nuria','Candela','Teresa','Jimena','Valeria','Elsa','Ariadna','Rebeca','Clara','Mar']
HOMBRES = ['Pablo','Javier','Daniel','Álvaro','Hugo','Sergio','Adrián','David','Diego','Mario','Iván','Raúl','Rubén','Jorge','Alejandro','Carlos','Marcos','Óscar','Gonzalo','Nacho','Víctor','Jaime','Andrés','Rodrigo','Guillermo','Samuel','Íker','Unai','Bruno','Héctor','Lucas','Manu','Pedro','Fran','Toni','Dani','Asier','Joel','Martín','Leo','Nico','Quique','Rafa','Teo','Aitor','Pol']
NB = ['Alex','Sam','Noa','Ari','Cris','Dani']

PROVINCIAS = ['Madrid'] * 62 + ['Toledo'] * 8 + ['Barcelona'] * 8 + ['Valencia'] * 8 + ['Sevilla'] * 4 + ['Málaga'] * 4 + ['Zaragoza'] * 3 + ['Bizkaia'] * 3

BIOS = {
  'yacht80s': ['Vivo en 1983 y no pienso volver', 'Si suena Toto en el coche, no se cambia', 'Buscando a alguien que cante Careless Whisper conmigo', 'Vinilos los domingos y vermú', 'Los 80 no se fueron, se escondieron en mi Spotify'],
  'indieanglo': ['Festivales, tote bags y café de especialidad', 'Mac DeMarco me entiende mejor que mi terapeuta', 'Buscando compañía para el próximo Primavera', 'Tengo una playlist para cada estado de ánimo', 'Indie triste, persona alegre'],
  'citypop': ['Obsesionada con el city pop japonés', 'Plastic Love en bucle desde 2019', 'Hago collages con portadas de discos japoneses'],
  'rockclasico': ['Si no tiene solo de guitarra, no me interesa', 'Camisetas de bandas que sí he escuchado', 'Led Zeppelin y cerveza fría', 'Toco la batería fatal pero con ganas'],
  'latino': ['Salsa los jueves, rumba los sábados', 'Héctor Lavoe es religión', 'Mi abuela me enseñó a bailar con Los Chichos'],
  'indieES': ['Busco gente para ir al Mad Cool', 'He visto a Vetusta Morla 11 veces', 'Lloro con Zahara, bailo con Rigoberta', 'Conciertos pequeños en salas grandes', 'Si te sabes Ruptura entera, hablamos'],
  'urbano': ['Perreo intenso y conversaciones profundas', 'Bad Bunny en el gym, Quevedo en la ducha', 'Busco compi para el próximo concierto en el Bernabéu', 'Mi Spotify Wrapped da miedo'],
  'pop': ['Me sé todas las coreos', 'Swiftie desde el instituto', 'Karaoke los viernes, quién se apunta', 'Pop sin complejos'],
  'rockES': ['Extremoduro y carretera', 'Fito en directo es lo más bonito que hay', 'Busco a alguien para ir a ver a Robe', 'Rock del barrio y bocata de calamares'],
  'electronica': ['Más de club que de terraza', 'Fred again.. me cambió la vida', 'Busco gente para ir a Sónar', 'Sesiones de domingo por la tarde'],
}
TROLL_BIOS = ['Escríbeme por privado 😏 tengo algo para ti', 'Gana 500€ a la semana desde casa, info en mi insta', 'Solo busco seguidores, sígueme y te sigo']

MENSAJES = ['Esta me recuerda a ti 😄', '¿Concierto juntos?', 'Si te gusta esto, tenemos que hablar', 'Tu música es un viaje', 'Te dejo esta joya', 'Pensé en ti al escucharla', '¿Café y vinilos?', 'Esta es mi favorita, ¿y la tuya?', 'Tenemos el mismo gusto, me asusta', None, None]
TROLL_MSG = ['Escríbeme al privado 😏', 'Sígueme en insta y te sigo', 'Gana dinero desde casa, mira mi insta', 'Hola guapa', 'Hola guapo']
REASONS = ['Me ha mandado spam con un enlace raro', 'Mensaje muy desagradable y fuera de lugar', 'Creo que es un perfil falso', 'Insiste aunque le he dicho que no', 'Usa la app para vender cosas', 'Parece menor por cómo escribe']

# Gustos de Martín que existen en el catálogo demo (para crear afinidad real)
MARTIN_TASTE = ['Daryl Hall & John Oates', 'Mac DeMarco', 'Men At Work', 'Journey', 'Masayoshi Takanaka', 'The Smiths', 'Phil Collins', 'The Police', 'Héctor Lavoe', 'Arctic Monkeys', 'Tears For Fears', 'Wham!', 'Spandau Ballet', 'Tame Impala', 'Creedence Clearwater Revival', 'The Doors', 'Whitesnake', 'Modern Talking', 'Daft Punk', 'Survivor', 'Los Chichos', 'Led Zeppelin']

def artist_data(name):
    return DEEZER.get(name)

def birthdate():
    age = random.choices(range(18, 39), weights=[2,3,5,7,8,9,9,9,8,7,6,5,4,4,3,3,2,2,2,1,1])[0]
    d = dt.date(2026, 12, 6) - dt.timedelta(days=int(age * 365.25 + random.randint(10, 340)))
    return d.isoformat()

users = []
names_used = {}
def make_name(pool):
    n = random.choice(pool)
    names_used[n] = names_used.get(n, 0) + 1
    return n

random.shuffle(PROVINCIAS)
# Los 14 primeros de Madrid serán afines a Martín; 3 trolls en Madrid
madrid_idx = [i for i, p in enumerate(PROVINCIAS) if p == 'Madrid']
affine = set(madrid_idx[:14])
trolls = set(madrid_idx[14:17])

for i in range(100):
    uid = str(uuid.uuid5(NS, f'demo-{i}'))
    prov = PROVINCIAS[i]
    if i in affine:
        # 9 mujeres que buscan hombres (posibles matches para ligar), el resto amistad
        idx = sorted(affine).index(i)
        if idx < 9:
            gender, mode, looking = 'mujer', random.choice(['ligar', 'ambos']), ['hombre'] if idx % 4 else ['hombre', 'mujer']
        else:
            gender = random.choice(['hombre', 'mujer', 'no_binario'])
            mode, looking = 'amistad', []
    elif i in trolls:
        gender = ['hombre', 'hombre', 'mujer'][sorted(trolls).index(i)]
        mode, looking = 'ligar', ['mujer'] if gender == 'hombre' else ['hombre']
    else:
        gender = random.choices(['mujer', 'hombre', 'no_binario'], weights=[48, 46, 6])[0]
        mode = random.choices(['ligar', 'amistad', 'ambos'], weights=[35, 30, 35])[0]
        if mode == 'amistad':
            looking = []
        else:
            r = random.random()
            if gender == 'mujer': looking = ['hombre'] if r < .72 else (['mujer'] if r < .87 else ['hombre', 'mujer'])
            elif gender == 'hombre': looking = ['mujer'] if r < .78 else (['hombre'] if r < .92 else ['hombre', 'mujer'])
            else: looking = random.choice([['mujer'], ['hombre'], ['mujer', 'hombre', 'no_binario']])
    name = make_name(MUJERES if gender == 'mujer' else HOMBRES if gender == 'hombre' else NB)

    # ---- gustos
    if i in affine:
        primary = random.choice(['yacht80s', 'indieanglo', 'yacht80s', 'citypop', 'rockclasico', 'latino'])
        secondary = random.sample([c for c in ['indieanglo', 'rockclasico', 'latino', 'electronica', 'yacht80s', 'citypop'] if c != primary], 2)
    else:
        primary = random.choices(list(CLUSTERS), weights=[4, 8, 2, 6, 4, 14, 14, 10, 9, 7])[0]
        secondary = random.sample([c for c in CLUSTERS if c != primary], random.choice([1, 1, 2]))
    chosen = {}
    for a in random.sample(CLUSTERS[primary], min(len(CLUSTERS[primary]), random.randint(6, 10))):
        chosen[a] = round(random.uniform(2.2, 4.6), 2)
    for c in secondary:
        for a in random.sample(CLUSTERS[c], random.randint(2, 5)):
            chosen.setdefault(a, round(random.uniform(1.0, 2.4), 2))
    if i in affine:  # afinidad directa con Martín
        for a in random.sample(MARTIN_TASTE, random.randint(7, 12)):
            chosen[a] = max(chosen.get(a, 0), round(random.uniform(2.0, 4.2), 2))
    for a in random.sample(sorted({x for v in CLUSTERS.values() for x in v}), 3):
        chosen.setdefault(a, 1.0)

    artists, tracks = [], []
    for a, w in chosen.items():
        d = artist_data(a)
        if not d or not d['tracks']: continue
        artists.append({'key': norm(d['name']), 'name': d['name'], 'weight': w})
        for t in random.sample(d['tracks'], min(len(d['tracks']), random.choice([1, 2, 2, 3]))):
            tracks.append({'key': f"{norm(t['title'])}|{norm(d['name'])}", 'title': t['title'], 'artist': d['name'], 'deezer_id': t['id']})
    # deduplicar claves de canciones
    seen = set(); tracks = [t for t in tracks if not (t['key'] in seen or seen.add(t['key']))]

    bio = random.choice(TROLL_BIOS) if i in trolls else (random.choice(BIOS[primary]) if random.random() < .82 else None)
    users.append(dict(i=i, id=uid, name=name, gender=gender, mode=mode, looking=looking, province=prov,
                      birthdate=birthdate(), bio=bio, ig=f'demo_sintonia_{i:03d}',
                      artists=artists, tracks=tracks, primary=primary, affine=i in affine, troll=i in trolls,
                      created_days=random.randint(1, 24)))

by_id = {u['id']: u for u in users}

# ---------------------------------------------------------------- compatibilidad aproximada (para elegir likes creíbles)
df = {}
for u in users:
    for a in u['artists']: df[a['key']] = df.get(a['key'], 0) + 1
def vec(u): return {a['key']: a['weight'] * math.log(1 + 100 / df[a['key']]) for a in u['artists']}
V = {u['id']: vec(u) for u in users}
def sim(a, b):
    va, vb = V[a], V[b]
    dot = sum(va[k] * vb[k] for k in va if k in vb)
    na = math.sqrt(sum(x * x for x in va.values())); nb = math.sqrt(sum(x * x for x in vb.values()))
    return dot / (na * nb) if na and nb else 0

def compatible(a, b):
    """Misma lógica de relación que find_soulmates."""
    if a['province'] != b['province'] or a['id'] == b['id']: return None
    if a['mode'] in ('ligar', 'ambos') and b['mode'] in ('ligar', 'ambos') and b['gender'] in a['looking'] and a['gender'] in b['looking']:
        return 'ligar'
    if a['mode'] in ('amistad', 'ambos') and b['mode'] in ('amistad', 'ambos'):
        return 'amistad'
    return None

likes = []          # (from, to, track_key, msg)
liked = set()
for u in users:
    if u['troll']: continue
    cands = [v for v in users if compatible(u, v) and not v['troll']]
    cands.sort(key=lambda v: -sim(u['id'], v['id']))
    n = random.randint(1, 5)
    for v in cands[:n + 2]:
        if len([l for l in likes if l[0] == u['id']]) >= n: break
        if random.random() < 0.8:
            t = random.choice(u['tracks'])['key'] if u['tracks'] and random.random() < .85 else None
            likes.append((u['id'], v['id'], t, random.choice(MENSAJES))); liked.add((u['id'], v['id']))

# reciprocidad: ~45 % de los likes recibidos se devuelven → matches
for (a, b, *_ ) in list(likes):
    if (b, a) not in liked and random.random() < 0.45:
        v = by_id[b]
        t = random.choice(v['tracks'])['key'] if v['tracks'] and random.random() < .85 else None
        likes.append((b, a, t, random.choice(MENSAJES))); liked.add((b, a))

# trolls: likes masivos con mensajes de spam
for u in users:
    if not u['troll']: continue
    targets = [v for v in users if v['province'] == 'Madrid' and v['id'] != u['id'] and not v['troll']]
    for v in random.sample(targets, 14):
        likes.append((u['id'], v['id'], None, random.choice(TROLL_MSG))); liked.add((u['id'], v['id']))

# con Martín: 9 afines le han dedicado una canción (pendientes: al devolver el like, match instantáneo)
affine_users = [u for u in users if u['affine']]
to_martin = [u for u in affine_users if u['gender'] == 'mujer' and u['mode'] in ('ligar', 'ambos')][:7] + \
            [u for u in affine_users if u['mode'] == 'amistad'][:2]
for u in to_martin:
    t = random.choice(u['tracks'])['key']
    likes.append((u['id'], MARTIN, t, random.choice(['Tus 80 son mis 80 😄', '¿Hall & Oates en directo algún día?', 'Por fin alguien que escucha a Takanaka', 'Tu música es un viaje', '¿Vinilos y vermú?', 'Esta me recuerda a ti 😄'])))
# 2 matches ya hechos con Martín (Martín les devuelve el like)
martin_matches = to_martin[:2]

# partidas entre matches demo
matches_demo = [(a, b) for (a, b, *_ ) in likes if (b, a) in liked and a < b and MARTIN not in (a, b)
                and not by_id[a]['troll'] and not by_id[b]['troll']]
games = random.sample(matches_demo, min(12, len(matches_demo)))

# denuncias a los trolls
troll_ids = [u['id'] for u in users if u['troll']]
reports = []
for t in troll_ids:
    reporters = [a for (a, b, *_ ) in likes if False]  # placeholder
    victims = [b for (a, b, *_ ) in likes if a == t]
    for r in random.sample(victims, random.randint(2, 4)):
        reports.append((r, t, random.choice(REASONS)))
# una denuncia "injusta" contra un usuario normal (para descartar)
normal = random.choice([u for u in users if u['province'] == 'Madrid' and not u['troll'] and not u['affine']])
reporter = random.choice([u for u in users if u['province'] == 'Madrid' and u['id'] != normal['id'] and not u['troll']])
reports.append((reporter['id'], normal['id'], 'No me ha contestado en Instagram'))

# ---------------------------------------------------------------- SQL
L = []
w = L.append
w('-- =====================================================================')
w('-- Sintonía: datos de DEMO (100 usuarios). Generado por gen_seed.py')
w('-- Requiere las migraciones 001-005. Los perfiles quedan con is_demo = true:')
w('-- solo los ven los administradores. Se borran con: select admin_purge_demo();')
w('-- =====================================================================')
w('begin;')
w('')
w('-- Actuar "como" un usuario: auth.uid() lee estos ajustes')
w("""create or replace function pg_temp.act_as(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, false);
  select set_config('request.jwt.claim.sub', u::text, false);
$$;""")
w('')
w('-- Sin avisos push durante la carga')
w('alter table public.likes disable trigger likes_notify;')
w('alter table public.games disable trigger games_notify;')
w('')
w('-- 1. Cuentas (sin contraseña: no se puede entrar con ellas)')
w('insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token, email_change_token_new, email_change) values')
rows = []
for u in users:
    created = f"now() - interval '{u['created_days']} days'"
    rows.append(f"  ('00000000-0000-0000-0000-000000000000', {q(u['id'])}, 'authenticated', 'authenticated', 'demo{u['i']:03d}@demo.sintonia.invalid', '', {created}, {created}, {created}, '{{\"provider\":\"email\",\"providers\":[\"email\"],\"demo\":true}}', '{{}}', '', '', '', '')")
w(',\n'.join(rows) + '\non conflict (id) do nothing;')
w('')
w('-- 2. Perfiles y música, con las funciones de la app')
for u in users:
    w(f"select pg_temp.act_as({q(u['id'])});")
    looking = 'array[' + ','.join(q(x) for x in u['looking']) + ']::text[]' if u['looking'] else "'{}'::text[]"
    w(f"select public.save_profile({q(u['name'])}, {q(u['birthdate'])}::date, {q(u['province'])}, {q(u['mode'])}, {q(u['gender'])}, {looking}, {q(u['bio'])}, {q(u['ig'])}, true, true);")
    w(f"select public.replace_library('csv', {q(json.dumps(u['artists'], ensure_ascii=False, separators=(',', ':')))}::jsonb, {q(json.dumps(u['tracks'], ensure_ascii=False, separators=(',', ':')))}::jsonb);")
w('')
w('update public.profiles p set is_demo = true, created_at = u.created_at')
w('from auth.users u where u.id = p.id and u.email like \'%@demo.sintonia.invalid\';')
w('')
w(f'-- 3. Likes con canción y mensaje ({len(likes)}), incluidos {len(to_martin)} hacia Martín')
for a, b, t, m in likes:
    w(f"select pg_temp.act_as({q(a)}); select public.send_like({q(b)}, {q(t)}, {q(m)});")
w('')
w('-- Martín devuelve el like a 2 de ellas: matches ya hechos para ver la pantalla de Matches')
for u in martin_matches:
    w(f"select pg_temp.act_as({q(MARTIN)}); select public.send_like({q(u['id'])}, null, '¡Qué buena elección!');")
w('')
w(f'-- 4. Partidas ({len(games)} entre matches demo + 1 reto pendiente para Martín)')
def game_block(a, b, a_acc, b_plays, b_acc):
    return f"""do $$
declare g uuid; r jsonb; i int;
begin
  perform pg_temp.act_as({q(a)});
  g := public.create_game({q(b)});
  select rounds into r from public.games where id = g;
  for i in 0..jsonb_array_length(r) - 1 loop
    perform public.answer_round(g, i, case when random() < {a_acc} then (r->i->>'answer')::int else ((r->i->>'answer')::int + 1) % jsonb_array_length(r->i->'options') end);
  end loop;
  {'' if not b_plays else f'''perform pg_temp.act_as({q(b)});
  for i in 0..jsonb_array_length(r) - 1 loop
    perform public.answer_round(g, i, case when random() < {b_acc} then (r->i->>'answer')::int else ((r->i->>'answer')::int + 1) % jsonb_array_length(r->i->'options') end);
  end loop;'''}
end $$;"""
for a, b in games:
    w(game_block(a, b, round(random.uniform(.4, .85), 2), random.random() < .75, round(random.uniform(.4, .85), 2)))
w(game_block(martin_matches[0]['id'], MARTIN, 0.6, False, 0))
w('')
w(f'-- 5. Denuncias para moderación ({len(reports)})')
for r, t, reason in reports:
    w(f"select pg_temp.act_as({q(r)}); select public.block_user({q(t)}, {q(reason)});")
w('')
w('-- 6. Fechas creíbles (todo no ocurre a la vez)')
w("update public.likes set created_at = now() - (random() * interval '9 days') where from_user in (select id from public.profiles where is_demo) or to_user in (select id from public.profiles where is_demo);")
w("update public.reports set created_at = now() - (random() * interval '3 days') where reporter in (select id from public.profiles where is_demo);")
w("update public.games set created_at = now() - (random() * interval '5 days') where created_by in (select id from public.profiles where is_demo);")
w('')
w('-- Restaurar')
w("select set_config('request.jwt.claims', '', false); select set_config('request.jwt.claim.sub', '', false);")
w('alter table public.likes enable trigger likes_notify;')
w('alter table public.games enable trigger games_notify;')
w('commit;')
w('')
w("select (select count(*) from public.profiles where is_demo) as usuarios_demo, (select count(*) from public.likes) as likes, (select count(*) from public.games) as partidas, (select count(*) from public.reports) as denuncias;")

open('demo.sql', 'w').write('\n'.join(L) + '\n')
json.dump({'users': [{k: u[k] for k in ('id', 'name', 'gender', 'mode', 'looking', 'province', 'affine', 'troll', 'primary')} for u in users],
           'to_martin': [u['name'] for u in to_martin], 'martin_matches': [u['name'] for u in martin_matches]},
          open('summary.json', 'w'), ensure_ascii=False, indent=1)

from collections import Counter
print('usuarios', len(users), Counter(u['province'] for u in users).most_common(4))
print('género', Counter(u['gender'] for u in users), 'modo', Counter(u['mode'] for u in users))
print('likes', len(likes), 'matches demo', len(matches_demo), 'partidas', len(games) + 1, 'denuncias', len(reports))
print('a Martín:', [u['name'] for u in to_martin], '| matches con Martín:', [u['name'] for u in martin_matches])
print('trolls:', [by_id[t]['name'] for t in troll_ids])
print('max likes por usuario', max(Counter(a for a, *_ in likes).values()), '| tamaño SQL', round(len('\n'.join(L)) / 1024), 'KB')
