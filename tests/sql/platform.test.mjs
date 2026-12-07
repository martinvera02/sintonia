import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDb, rejects, uid, ARTISTS, DEMO_SEED_PATH } from './db.mjs';

let t;

before(async () => {
  t = await createDb();
  await t.user(1, { name: 'Martín', artists: ARTISTS.indie });
  await t.user(2, { name: 'Lucía', artists: ARTISTS.indie });
});

test('el esquema se puede aplicar dos veces sin errores (idempotente)', async () => {
  const { SCHEMA } = await import('./db.mjs');
  await t.db.exec(SCHEMA);
});

test('la configuración privada (secreto de avisos) es inaccesible para la app', async () => {
  const [s] = await t.admin("select length(value) l from private.settings where key = 'notify_secret'");
  assert.equal(s.l, 64);
  await rejects(t.as(1, "select get_private_setting('notify_secret')"));
  await rejects(t.as(1, 'select * from private.settings'));
  await rejects(t.anon("select get_private_setting('notify_secret')"));
  await rejects(t.as(1, "select init_private_setting('vapid','x')"));
  await rejects(t.as(1, 'select * from pair_similarity($1,$2)', [uid(1), uid(2)]));
});

test('suscripciones push: guardar, máximo 5 por persona y solo las propias', async () => {
  for (let i = 0; i < 7; i++) await t.as(1, 'select save_push_subscription($1,$2,$3)', [`https://push.example/${i}`, 'k', 'a']);
  assert.equal((await t.as(1, 'select * from push_subscriptions')).length, 5);
  assert.equal((await t.as(2, 'select * from push_subscriptions')).length, 0);
  await rejects(t.as(1, 'select save_push_subscription($1,$2,$3)', ['http://inseguro', 'k', 'a']));
});

test('un aviso que falla nunca rompe el like (sin pg_net en pruebas)', async () => {
  await t.as(2, 'select save_push_subscription($1,$2,$3)', ['https://push.example/lucia', 'k', 'a']);
  const [{ m }] = await t.as(1, 'select send_like($1,null,null) as m', [uid(2)]);
  assert.equal(m, false);
  assert.equal((await t.admin('select count(*)::int n from likes'))[0].n, 1);
});

test('las funciones sensibles no se pueden llamar sin sesión', async () => {
  for (const sql of ['select export_my_data()', 'select give_consent(true,true)', "select compare_with_invite('x')",
    "select save_push_subscription('https://a','b','c')", 'select * from my_matches()']) {
    await rejects(t.anon(sql));
  }
});

test('el seed de demo carga entero y queda aislado', async () => {
  const MARTIN = 'aaf02ee3-7795-42d4-b219-dd92badb307d';
  await t.addUser(MARTIN);
  await t.as(MARTIN, "select save_profile('Martín','2002-03-10','Madrid','ambos','hombre','{mujer}',null,'martin_demo',true,true)");
  await t.as(MARTIN, 'select replace_library($1,$2::jsonb,$3::jsonb)', ['csv', JSON.stringify(
    ['Phil Collins', 'Tears For Fears', 'Mac DeMarco', 'The Smiths', 'Journey', 'Wham!'].map((n) => ({ key: n.toLowerCase(), name: n, weight: 3 }))), '[]']);
  await t.makeAdmin(MARTIN);
  const res = await t.db.exec(readFileSync(DEMO_SEED_PATH, 'utf8'));
  const counts = res[res.length - 1].rows[0];
  assert.equal(counts.usuarios_demo, 100);
  assert.ok(counts.likes > 300 && counts.partidas >= 10 && counts.denuncias >= 10);
  const [trg] = await t.admin("select count(*)::int n from pg_trigger where tgname in ('likes_notify','games_notify') and tgenabled = 'O'");
  assert.equal(trg.n, 2, 'los avisos quedan reactivados');
  assert.ok((await t.as(MARTIN, 'select * from find_soulmates()')).length > 5, 'el admin ve la demo');
  assert.ok(!(await t.as(1, 'select display_name from find_soulmates(100)')).some((r) => r.display_name !== 'Lucía'), 'un usuario normal no ve demo');
});
