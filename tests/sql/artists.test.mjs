import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createDb } from './db.mjs';

let t;
const page = async (slug) => (await t.anon('select artist_page($1) as p', [slug]))[0].p;

before(async () => {
  t = await createDb();
  const base = ['Rosalía', 'Quevedo', 'Bad Gyal', 'C. Tangana'];
  // 4 en Madrid y 1 en Soria escuchan a Vetusta Morla; 3 de ellos, también a Biznaga
  await t.user(1, { province: 'Madrid', artists: [...base, 'Vetusta Morla', 'Biznaga'] });
  await t.user(2, { province: 'Madrid', artists: [...base, 'Vetusta Morla', 'Biznaga'] });
  await t.user(3, { province: 'Madrid', artists: [...base, 'Vetusta Morla', 'Biznaga'] });
  await t.user(4, { province: 'Madrid', artists: [...base, 'Vetusta Morla'] });
  await t.user(5, { province: 'Soria', artists: [...base, 'Vetusta Morla', 'Mariya Takeuchi'] });
  await t.user(6, { province: 'Madrid', artists: [...base, 'Vetusta Morla'] });
  await t.admin("update profiles set is_demo = true where display_name = (select display_name from profiles order by created_at offset 5 limit 1)");
});

test('cifras agregadas, sin demo, y la provincia con menos de 3 va a «otras»', async () => {
  const p = await page('vetusta-morla');
  assert.equal(p.name, 'Vetusta Morla');
  assert.equal(p.listeners, 5);
  assert.deepEqual(p.provinces, [{ province: 'Madrid', n: 4 }]);
  assert.equal(p.other_provinces, 1, 'Soria tiene 1: no se publica por separado');
});

test('relacionados: solo con 3 o más coincidencias', async () => {
  const p = await page('vetusta-morla');
  const names = p.related.map((r) => r.name);
  assert.ok(names.includes('Biznaga'));
  assert.ok(!names.includes('Mariya Takeuchi'), 'solo 1 persona: no se publica');
  assert.ok(p.related.every((r) => r.n >= 3 && r.slug));
});

test('con menos de 3 oyentes no se publica ningún número', async () => {
  const p = await page('mariya-takeuchi');
  assert.deepEqual(p, { slug: 'mariya-takeuchi', name: 'Mariya Takeuchi', few: true });
});

test('slug tolerante y artista desconocido', async () => {
  assert.equal((await page('Vetusta Morla')).listeners, 5);
  assert.equal(await page('no-existe-nadie'), null);
  assert.equal(await page(''), null);
});
