import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, uid } from './db.mjs';

// Escenario en Zaragoza: todos comparten los mismos 5 artistas; cambian las canciones
const ARTISTAS = ['Vetusta Morla', 'Zahara', 'Los Planetas', 'Hinds', 'Carolina Durante'];
const song = (title, artist) => ({ title, artist });
const RUPTURA = song('Ruptura', 'Triángulo de Amor Bizarro');
const COPENHAGUE = song('Copenhague', 'Vetusta Morla');
const COMUNES = [COPENHAGUE, song('Peces de ciudad', 'Zahara')];

let t;
const scoreOf = async (viewer, name) => (await t.as(viewer, 'select * from find_soulmates()')).find((r) => r.display_name === name);

before(async () => {
  t = await createDb();
  const z = { province: 'Zaragoza', mode: 'amistad' };
  await t.user(1, { ...z, name: 'Yo', artists: ARTISTAS, tracks: [RUPTURA, ...COMUNES] });
  await t.user(2, { ...z, name: 'MismasCanciones', artists: ARTISTAS, tracks: [RUPTURA, ...COMUNES] });
  await t.user(3, { ...z, name: 'SoloArtistas', artists: ARTISTAS, tracks: [song('Otra', 'Hinds'), song('Distinta', 'Los Planetas')] });
  // Copenhague es masiva: la tienen muchas personas en otras provincias
  for (let n = 10; n < 16; n++) {
    // una de ellas también tiene "Peces de ciudad": así Ruptura queda como la más rara
    const tracks = n === 10 ? [COPENHAGUE, COMUNES[1]] : [COPENHAGUE];
    await t.user(n, { province: 'Teruel', name: `Fan${n}`, artists: ['Vetusta Morla', 'X1', 'X2', 'X3', `X${n}`], tracks });
  }
});

test('compartir canciones sube la sintonía frente a compartir solo artistas', async () => {
  const con = await scoreOf(1, 'MismasCanciones');
  const sin = await scoreOf(1, 'SoloArtistas');
  assert.ok(con.score > sin.score, `con canciones ${con.score} > solo artistas ${sin.score}`);
  assert.equal(sin.shared_tracks.length, 0);
});

test('devuelve las canciones en común, de la más reveladora a la menos', async () => {
  const r = await scoreOf(1, 'MismasCanciones');
  assert.equal(r.shared_tracks.length, 3);
  assert.equal(r.shared_tracks[0], 'Ruptura — Triángulo de Amor Bizarro', 'la rara va primero');
  assert.equal(r.shared_tracks.at(-1), 'Copenhague — Vetusta Morla', 'la masiva va al final');
});

test('el dato destacado es lo más raro que compartís, con los oyentes de tu provincia', async () => {
  const r = await scoreOf(1, 'MismasCanciones');
  assert.deepEqual(r.highlight, { kind: 'track', label: 'Ruptura — Triángulo de Amor Bizarro', listeners: 2, scope: 'Zaragoza' });
  const s = await scoreOf(1, 'SoloArtistas');
  assert.equal(s.highlight.kind, 'artist');
  assert.equal(s.highlight.listeners, 3, 'los tres de Zaragoza escuchan ese artista');
});

test('la sintonía es simétrica', async () => {
  const a = await scoreOf(1, 'MismasCanciones');
  const b = await scoreOf(2, 'Yo');
  assert.equal(a.score, b.score);
});

test('ranking e invitación dan el mismo porcentaje para la misma pareja', async () => {
  const ranking = await scoreOf(1, 'SoloArtistas');
  const [pair] = await t.admin('select * from pair_similarity($1, $2)', [uid(1), uid(3)]);
  assert.equal(pair.score, ranking.score);
  assert.deepEqual(pair.shared, ranking.shared);

  const [{ invite_code: code }] = await t.admin('select invite_code from profiles where id = $1', [uid(3)]);
  const [{ compare_with_invite: c }] = await t.as(1, 'select compare_with_invite($1)', [code]);
  assert.equal(c.score, ranking.score);
  assert.deepEqual(c.highlight, ranking.highlight);
});

test('entre provincias distintas, los oyentes se cuentan en toda la app', async () => {
  const [{ invite_code: code }] = await t.admin('select invite_code from profiles where id = $1', [uid(10)]);
  const [{ compare_with_invite: c }] = await t.as(1, 'select compare_with_invite($1)', [code]);
  // Con Fan10 (Teruel) lo más raro en común es "Peces de ciudad": la tenemos 3 personas en toda la app
  assert.deepEqual(c.highlight, { kind: 'track', label: 'Peces de ciudad — Zahara', listeners: 3, scope: null });
});

test('personas sin canciones siguen funcionando (solo artistas)', async () => {
  await t.user(20, { province: 'Zaragoza', mode: 'amistad', name: 'SinCanciones', artists: ARTISTAS });
  const r = await scoreOf(1, 'SinCanciones');
  assert.ok(r.score > 0);
  assert.deepEqual(r.shared_tracks, []);
});
