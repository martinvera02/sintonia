import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, uid, ARTISTS } from './db.mjs';

let t;
const names = async (n, limit = 30) => (await t.as(n, 'select display_name from find_soulmates($1)', [limit])).map((r) => r.display_name);

before(async () => {
  t = await createDb();
  // Martín: hombre, lo que surja, le interesan mujeres; escucha indie + algo de 80s
  await t.user(1, { name: 'Martín', gender: 'hombre', mode: 'ambos', looking: ['mujer'], artists: [...ARTISTS.indie, 'Phil Collins'] });
  // Lucía: mujer, ligar con hombres, indie → relación "ligar"
  await t.user(2, { name: 'Lucía', gender: 'mujer', mode: 'ligar', looking: ['hombre'], artists: ARTISTS.indie });
  // Pablo: hombre, amistad, indie → relación "amistad"
  await t.user(3, { name: 'Pablo', gender: 'hombre', mode: 'amistad', artists: ARTISTS.indie.slice(0, 5) });
  // Sara: mujer, ligar con mujeres → incompatible por preferencias y no quiere amistad
  await t.user(4, { name: 'Sara', gender: 'mujer', mode: 'ligar', looking: ['mujer'], artists: ARTISTS.indie });
  // Ana: Toledo, mismos gustos → fuera por provincia
  await t.user(5, { name: 'Ana', province: 'Toledo', mode: 'amistad', artists: ARTISTS.indie });
  // Dani: Madrid, gustos totalmente distintos → sin artistas en común, no aparece
  await t.user(6, { name: 'Dani', gender: 'hombre', mode: 'amistad', artists: ARTISTS.urbano });
  // Irene: comparte solo un artista raro (Phil Collins) con Martín
  await t.user(7, { name: 'Irene', gender: 'mujer', mode: 'amistad', artists: ['Phil Collins', ...ARTISTS.urbano.slice(0, 4)] });
  // Sin música todavía: nunca aparece
  await t.user(8, { name: 'SinMusica', mode: 'amistad' });
});

test('solo aparece gente de tu provincia, compatible y con artistas en común', async () => {
  const list = await names(1);
  assert.ok(list.includes('Lucía') && list.includes('Pablo') && list.includes('Irene'));
  for (const out of ['Sara', 'Ana', 'Dani', 'SinMusica', 'Martín']) assert.ok(!list.includes(out), `${out} no debería aparecer`);
});

test('la relación respeta modo y preferencias', async () => {
  const rows = await t.as(1, 'select display_name, relation from find_soulmates()');
  const rel = Object.fromEntries(rows.map((r) => [r.display_name, r.relation]));
  assert.equal(rel['Lucía'], 'ligar');
  assert.equal(rel['Pablo'], 'amistad');
});

test('ordenado de mayor a menor, porcentajes entre 0 y 100 y artistas en común', async () => {
  const rows = await t.as(1, 'select display_name, score, shared from find_soulmates()');
  const scores = rows.map((r) => r.score);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
  assert.ok(scores.every((s) => s >= 0 && s <= 100));
  assert.equal(rows[0].display_name, 'Lucía'); // comparte 6 artistas
  assert.ok(rows[0].shared.length > 0 && rows[0].shared.length <= 5);
  assert.deepEqual(rows.find((r) => r.display_name === 'Irene').shared, ['Phil Collins']);
});

test('la compatibilidad es simétrica', async () => {
  const a = (await t.as(1, 'select score from find_soulmates() where display_name = $1', ['Lucía']))[0].score;
  const b = (await t.as(2, 'select score from find_soulmates() where display_name = $1', ['Martín']))[0].score;
  assert.equal(a, b);
});

test('rareza: compartir un artista minoritario puntúa más que uno masivo', async () => {
  // 5 personas más escuchan Bad Bunny → se vuelve "masivo"
  for (let n = 20; n < 25; n++) await t.user(n, { name: `Fan${n}`, province: 'Sevilla', artists: ['Bad Bunny', ...ARTISTS.ochentas.slice(1)] });
  await t.user(30, { name: 'Raro', province: 'Valencia', mode: 'amistad', artists: ['Hinds', 'Cosa1', 'Cosa2', 'Cosa3', 'Cosa4'] });
  await t.user(31, { name: 'Masivo', province: 'Valencia', mode: 'amistad', artists: ['Bad Bunny', 'Cosa5', 'Cosa6', 'Cosa7', 'Cosa8'] });
  await t.user(32, { name: 'Yo', province: 'Valencia', mode: 'amistad', artists: ['Hinds', 'Bad Bunny', 'Cosa9', 'Cosa10', 'Cosa11'] });
  const rows = await t.as(32, 'select display_name, score from find_soulmates()');
  const s = Object.fromEntries(rows.map((r) => [r.display_name, r.score]));
  assert.ok(s.Raro > s.Masivo, `Raro ${s.Raro} debería superar a Masivo ${s.Masivo}`);
});

test('bloquear oculta en las dos direcciones', async () => {
  await t.as(2, 'select block_user($1, null)', [uid(1)]);
  assert.ok(!(await names(1)).includes('Lucía'));
  assert.ok(!(await names(2)).includes('Martín'));
  await t.admin('delete from blocks');
});

test('los perfiles demo solo los ven administradores y otros demo', async () => {
  await t.admin('update profiles set is_demo = true where id = $1', [uid(3)]); // Pablo es demo
  assert.ok(!(await names(1)).includes('Pablo'), 'un usuario normal no ve demo');
  await t.makeAdmin(1);
  assert.ok((await names(1)).includes('Pablo'), 'un administrador sí');
  await t.admin('update profiles set is_demo = false where id = $1', [uid(3)]);
});

test('los suspendidos desaparecen y no ven a nadie', async () => {
  await t.admin('update profiles set suspended_at = now() where id = $1', [uid(2)]);
  assert.ok(!(await names(1)).includes('Lucía'));
  assert.equal((await names(2)).length, 0);
  await t.admin('update profiles set suspended_at = null where id = $1', [uid(2)]);
});

test('find_soulmates sin sesión no devuelve nada y no se puede llamar como anónimo', async () => {
  await assert.rejects(t.anon('select * from find_soulmates()'));
});
