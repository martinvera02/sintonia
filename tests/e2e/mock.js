// Supabase falso para las pruebas end-to-end.
// Intercepta todas las peticiones a mock.supabase.co y a /api, y guarda las llamadas RPC para poder comprobarlas.

export const ME = 'aaf02ee3-0000-4000-8000-000000000001';

export function baseState() {
  return {
    loggedIn: true,
    profile: {
      id: ME, display_name: 'Martín', birthdate: '2002-03-10', province: 'Madrid', mode: 'ambos', gender: 'hombre',
      looking_for: ['mujer'], bio: 'Siempre en primera fila', music_source: 'csv', last_import_at: '2026-12-06T12:00:00Z',
      terms_accepted_at: '2026-12-06T12:00:00Z', sensitive_consent_at: '2026-12-06T12:00:00Z', invite_code: 'a1b2c3d4',
      suspended_at: null, suspension_reason: null, is_demo: false,
    },
    profileError: false,
    isAdmin: false,
    soulmates: [
      { user_id: 'u-lucia', display_name: 'Lucía', age: 25, relation: 'ligar', bio: 'Busco gente para ir al Mad Cool', score: 91, shared: ['Triángulo de Amor Bizarro', 'Vetusta Morla', 'Carolina Durante'], i_liked: false,
        shared_tracks: ['Ruptura — Triángulo de Amor Bizarro', 'Copenhague — Vetusta Morla'], highlight: { kind: 'track', label: 'Ruptura — Triángulo de Amor Bizarro', listeners: 3, scope: 'Madrid' } },
      { user_id: 'u-pablo', display_name: 'Pablo', age: 27, relation: 'amistad', bio: null, score: 78, shared: ['Vetusta Morla', 'Quevedo'], i_liked: false, shared_tracks: [], highlight: { kind: 'artist', label: 'Quevedo', listeners: 40, scope: 'Madrid' } },
      { user_id: 'u-irene', display_name: 'Irene', age: 23, relation: 'ligar', bio: 'Indie y vermut', score: 64, shared: ['Carolina Durante'], i_liked: true },
    ],
    likeIsMatch: true,
    matches: [{ user_id: 'u-lucia', display_name: 'Lucía', age: 25, province: 'Madrid', instagram: 'lucia.mad', their_song_title: 'Copenhague', their_song_artist: 'Vetusta Morla', their_song_deezer_id: 1, their_message: '¿Mad Cool este año?', matched_at: '2026-12-06T12:00:00Z' }],
    games: [{ game_id: 'g1', rival_id: 'u-lucia', rival_name: 'Lucía', created_at: '2026-12-06T12:00:00Z', my_score: 0, my_finished: false, rival_score: 6, rival_finished: true, total: 3 }],
    game: {
      id: 'g1', my_answers: [], my_score: 0, my_finished: false, rival_id: 'u-lucia', rival_name: 'Lucía', rival_score: 6, rival_finished: true,
      rounds: [0, 1, 2].map((i) => ({ deezer_id: 100 + i, options: ['Copenhague — Vetusta Morla', 'Malamente — ROSALÍA', 'Ruptura — Triángulo de Amor Bizarro', 'Cayó la noche — Quevedo'] })),
    },
    answers: [0, 2, 1], // respuesta correcta de cada ronda
    artists: [['Vetusta Morla', 4.2], ['Carolina Durante', 3.6], ['Triángulo de Amor Bizarro', 3.1], ['Rosalía', 2.8], ['Quevedo', 2.2], ['Zahara', 2.0]].map(([artist_name, weight]) => ({ artist_name, weight })),
    tracks: [['k1', 'Copenhague', 'Vetusta Morla'], ['k2', 'Ruptura', 'Triángulo de Amor Bizarro'], ['k3', 'Malamente', 'ROSALÍA']].map(([track_key, title, artist_name]) => ({ track_key, title, artist_name })),
    invite: { self: false, user_id: 'u-nerea', display_name: 'Nerea', age: 26, province: 'Toledo', bio: null, score: 83, shared: ['Zahara', 'Los Planetas'], i_liked: false },
    reports: [{ id: 1, reason: 'Mensaje desagradable', created_at: '2026-12-06T12:40:00Z', status: 'open', resolution_note: null, reporter_name: 'Lucía', reported_id: 'u-troll', reported_name: 'Dani', reported_age: 29, reported_province: 'Madrid', reported_bio: null, reported_instagram: 'dani.xx', reported_suspended: false, reports_against: 2 }],
    stats: { usuarios: 37, demo: 0, con_musica: 31, nuevos_7d: 12, likes_24h: 18, matches: 6, partidas: 9, con_avisos: 14, suspendidos: 0, denuncias_abiertas: 1, por_provincia: [{ provincia: 'Madrid', n: 29 }] },
    discover: [
      { title: 'Maldita dulzura', artist_name: 'Vetusta Morla', deezer_id: 201, cover_url: null, reason: 'shared' },
      { title: 'Una ciudad cualquiera', artist_name: 'Biznaga', deezer_id: 202, cover_url: null, reason: 'theirs' },
    ],
    nationalList: [
      { user_id: 'u-ceci', display_name: 'Ceci', age: 27, relation: 'amistad', bio: 'Del sur', province: 'Sevilla', score: 88,
        shared: ['Vetusta Morla'], i_liked: false, shared_tracks: [], highlight: { kind: 'artist', label: 'Vetusta Morla', listeners: 12, scope: null } },
      { user_id: 'u-dani', display_name: 'Dani', age: 30, relation: 'amistad', bio: null, province: 'Bizkaia', score: 71,
        shared: ['Rosalía'], i_liked: false, shared_tracks: [], highlight: null },
    ],
    artistPages: {
      'vetusta-morla': {
        slug: 'vetusta-morla', name: 'Vetusta Morla', few: false, listeners: 23, members: 300,
        provinces: [{ province: 'Madrid', n: 14 }, { province: 'Valencia', n: 5 }], other_provinces: 4,
        related: [{ name: 'Biznaga', slug: 'biznaga', n: 6 }, { name: 'Carolina Durante', slug: 'carolina-durante', n: 5 }],
      },
      biznaga: { slug: 'biznaga', name: 'Biznaga', few: true },
    },
    provinceStats: { province: 'Madrid', members: 40, position: 3, goal: 10 },
    funnel: {
      embudo: { registrados: 20, con_musica: 15, dieron_like: 9, con_match: 4, jugaron: 2 },
      dias: Array.from({ length: 7 }, (_, i) => ({ dia: `2026-12-0${i + 1}`, registros: 2, likes: 3, matches: 1, partidas: 0 })),
    },
    calls: [],
  };
}

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

export async function mockSupabase(page, overrides = {}) {
  const state = { ...baseState(), ...overrides };
  state.profile = { ...baseState().profile, ...(overrides.profile ?? {}) };

  if (state.loggedIn) {
    const session = {
      access_token: 'e2e', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 86400, refresh_token: 'r',
      user: { id: ME, aud: 'authenticated', role: 'authenticated', email: 'martin@correo.com' },
    };
    await page.addInitScript((s) => localStorage.setItem('sb-mock-auth-token', s), JSON.stringify(session));
  }

  await page.route('**/mock.supabase.co/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    let args = {};
    try { args = req.postDataJSON() ?? {}; } catch { /* sin cuerpo */ }

    if (path.startsWith('/rest/v1/rpc/')) {
      const name = path.split('/').pop();
      state.calls.push({ name, args });
      switch (name) {
        case 'find_soulmates':
          if (state.legacyDb && 'p_scope' in args) {
            return json(route, { code: 'PGRST202', message: 'Could not find the function public.find_soulmates(p_limit, p_scope)' }, 404);
          }
          return json(route, args.p_scope === 'espana' ? state.nationalList : state.soulmates);
        case 'set_national': state.profile.national = !!args.p_on; return json(route, !!args.p_on);
        case 'send_like': return json(route, state.likeIsMatch);
        case 'my_matches': return json(route, state.matches);
        case 'my_games': return json(route, state.games);
        case 'get_game': return json(route, state.game);
        case 'answer_round': {
          const answer = state.answers[args.p_round];
          return json(route, { correct: args.p_choice === answer, answer, score: 0, finished: args.p_round === state.answers.length - 1 });
        }
        case 'create_game': return json(route, 'g1');
        case 'discover_from_match': return json(route, state.discover);
        case 'province_stats': return json(route, state.provinceStats);
        case 'artist_page': return json(route, state.artistPages[args.p_slug] ?? null);
        case 'admin_funnel': return json(route, state.funnel);
        case 'is_admin': return json(route, state.isAdmin);
        case 'admin_stats': return json(route, state.stats);
        case 'admin_reports': return json(route, state.reports);
        case 'get_invite': return json(route, [{ display_name: 'Lucía', province: 'Madrid' }]);
        case 'compare_with_invite': return json(route, state.invite);
        case 'export_my_data': return json(route, { perfil: state.profile, artistas: [] });
        default: return json(route, null);
      }
    }
    if (path.startsWith('/rest/v1/profiles')) {
      if (state.profileError) return route.abort('failed');
      return json(route, state.profile);
    }
    if (path.startsWith('/rest/v1/private_contacts')) return json(route, { instagram: 'martinvera' });
    if (path.startsWith('/rest/v1/user_artists')) return json(route, state.artists);
    if (path.startsWith('/rest/v1/user_tracks')) return json(route, state.tracks);
    if (path.startsWith('/rest/v1/push_subscriptions')) return json(route, []);
    if (path.startsWith('/auth/v1/token')) {
      state.calls.push({ name: 'auth:token', args });
      return json(route, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400);
    }
    if (path.startsWith('/auth/v1/signup')) {
      state.calls.push({ name: 'auth:signup', args });
      return json(route, { id: 'new', email: args.email, identities: [{ id: 'i1' }], aud: 'authenticated', role: 'authenticated' });
    }
    if (path.startsWith('/auth/v1/recover') || path.startsWith('/auth/v1/otp')) {
      state.calls.push({ name: `auth:${path.split('/').pop()}`, args });
      return json(route, {});
    }
    return json(route, {});
  });

  await page.route('**/api/previews**', (route) => json(route, { previews: {} }));
  await page.route('**/functions/v1/push', (route) => json(route, { publicKey: 'x' }));
  return state;
}

export const called = (state, name) => state.calls.filter((c) => c.name === name);
