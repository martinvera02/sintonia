import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, rejects, uid } from './db.mjs';

let t;
const ARTISTS = ['Vetusta Morla', 'Rosalía', 'Quevedo', 'Bad Gyal', 'Love of Lesbian'];

before(async () => {
  t = await createDb();
  await t.user(1, { province: 'Teruel', artists: ARTISTS });
  await t.user(2, { province: 'Teruel', artists: ARTISTS });
  await t.user(3, { province: 'Teruel' });                       // sin música: no cuenta
  await t.user(4, { province: 'Soria', artists: ARTISTS });
  await t.user(5, { province: 'Teruel', artists: ARTISTS });
  await t.admin('update profiles set is_demo = true where id = $1', [uid(5)]);
});

test('province_stats cuenta solo gente real con música de tu provincia', async () => {
  const [{ province_stats: s }] = await t.as(1, 'select province_stats()');
  assert.deepEqual(s, { province: 'Teruel', members: 2, position: 1, goal: 10 });
  const [{ province_stats: s2 }] = await t.as(2, 'select province_stats()');
  assert.equal(s2.position, 2);
  await rejects(t.anon('select province_stats()'));
});

test('admin_funnel: solo moderación, sin contar la demo', async () => {
  await t.as(1, 'select send_like($1, null, null)', [uid(2)]);
  await t.as(2, 'select send_like($1, null, null)', [uid(1)]);
  await rejects(t.as(1, 'select admin_funnel()'));
  await t.makeAdmin(4);
  const [{ admin_funnel: f }] = await t.as(4, 'select admin_funnel(7)');
  assert.deepEqual(f.embudo, { registrados: 4, con_musica: 3, dieron_like: 2, con_match: 2, jugaron: 0 });
  assert.equal(f.dias.length, 7);
  const today = f.dias.at(-1);
  assert.equal(today.registros, 4);
  assert.equal(today.likes, 2);
  assert.equal(today.matches, 1);
});
