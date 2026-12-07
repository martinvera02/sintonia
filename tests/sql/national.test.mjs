import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, rejects, uid } from './db.mjs';

let t;
const ARTISTS = ['Vetusta Morla', 'Rosalía', 'Quevedo', 'Bad Gyal', 'Love of Lesbian', 'Carolina Durante'];
const names = async (n, scope) =>
  (await t.as(n, 'select display_name from find_soulmates(30, $1)', [scope])).map((r) => r.display_name).sort();

before(async () => {
  t = await createDb();
  await t.user(1, { name: 'Ana', province: 'Madrid', mode: 'amistad', artists: ARTISTS });
  await t.user(2, { name: 'Bea', province: 'Madrid', mode: 'amistad', artists: ARTISTS });
  await t.user(3, { name: 'Ceci', province: 'Sevilla', mode: 'amistad', artists: ARTISTS });
  await t.user(4, { name: 'Dani', province: 'Bizkaia', mode: 'amistad', artists: ARTISTS });
});

test('por defecto el ranking sigue siendo de tu provincia', async () => {
  assert.deepEqual(await names(1), ['Bea']);
  const [r] = await t.as(1, 'select province from find_soulmates()');
  assert.equal(r.province, 'Madrid');
});

test('sin activarlo, el ranking de España está vacío', async () => {
  assert.deepEqual(await names(1, 'espana'), []);
});

test('es recíproco: solo ves a quien también lo ha activado', async () => {
  await t.as(1, 'select set_national(true)');
  await t.as(3, 'select set_national(true)');
  assert.deepEqual(await names(1, 'espana'), ['Ceci']);
  assert.deepEqual(await names(3, 'espana'), ['Ana']);
  assert.deepEqual(await names(4, 'espana'), [], 'Dani no lo ha activado: no ve a nadie');
  const [ceci] = await t.as(1, "select province, highlight from find_soulmates(30, 'espana')");
  assert.equal(ceci.province, 'Sevilla');
  assert.equal(ceci.highlight.scope, null, 'fuera de tu provincia, los oyentes se cuentan en toda España');
});

test('dedicar una canción a alguien de otra provincia solo con los dos activados', async () => {
  await t.as(1, 'select send_like($1, null, null)', [uid(3)]);
  await rejects(t.as(1, 'select send_like($1, null, null)', [uid(4)]), 'provincia');
  await t.as(3, 'select set_national(false)');
  assert.deepEqual(await names(1, 'espana'), [], 'al desactivarlo desaparece');
  await rejects(t.as(1, 'select send_like($1, null, null)', [uid(3)]), 'provincia');
});

test('solo puedes cambiar tu propia opción', async () => {
  await rejects(t.anon('select set_national(true)'));
  await rejects(t.as(2, 'update profiles set national = true where id = $1', [uid(4)]).then(async () => {
    const [{ national }] = await t.admin('select national from profiles where id = $1', [uid(4)]);
    if (!national) throw new Error('sin efecto');
  }));
});
