import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, rejects, uid, ARTISTS } from './db.mjs';

let t;
before(async () => { t = await createDb(); });

const save = (n, o = {}) => t.as(n, 'select save_profile($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [
  o.name ?? 'Ana', o.birthdate ?? '1998-01-01', o.province ?? 'Madrid', o.mode ?? 'amistad', o.gender ?? 'mujer',
  o.looking ?? [], o.bio ?? null, o.instagram ?? 'ana_ig', o.terms ?? true, o.sensitive ?? false,
]);

test('el alta exige aceptar condiciones y ser mayor de edad', async () => {
  await t.addUser(1);
  await rejects(save(1, { terms: false }), 'condiciones');
  await rejects(save(1, { birthdate: '2015-01-01' }), 'mayor de 18');
  await save(1);
  const [p] = await t.admin('select terms_accepted_at, sensitive_consent_at, invite_code from profiles where id=$1', [uid(1)]);
  assert.ok(p.terms_accepted_at);
  assert.equal(p.sensitive_consent_at, null);
  assert.match(p.invite_code, /^[a-z0-9]{8}$/);
});

test('validaciones con mensajes claros', async () => {
  await t.addUser(2);
  await rejects(save(2, { province: 'Narnia' }), 'Provincia no válida');
  await rejects(save(2, { name: 'A' }), 'nombre');
  await rejects(save(2, { instagram: 'mal usuario!' }), 'Instagram');
  await rejects(save(2, { mode: 'ligar', looking: ['hombre'] }), 'consentimiento');
  await rejects(save(2, { mode: 'ligar', looking: [], sensitive: true }), 'a quién');
});

test('ligar guarda el consentimiento; pasar a amistad lo retira y borra preferencias', async () => {
  await t.addUser(3);
  await save(3, { mode: 'ligar', looking: ['hombre'], sensitive: true });
  let [p] = await t.admin('select sensitive_consent_at, looking_for from profiles where id=$1', [uid(3)]);
  assert.ok(p.sensitive_consent_at);
  await save(3, { mode: 'ligar', looking: ['hombre', 'mujer'], terms: false, sensitive: false }); // editar sin repetir
  await save(3, { mode: 'amistad', looking: ['hombre'], terms: false });
  [p] = await t.admin('select mode, sensitive_consent_at, looking_for from profiles where id=$1', [uid(3)]);
  assert.equal(p.mode, 'amistad');
  assert.equal(p.sensitive_consent_at, null);
  assert.deepEqual(p.looking_for, []);
});

test('la fecha de nacimiento no se puede cambiar después del alta', async () => {
  await save(1, { birthdate: '1980-01-01', terms: false });
  const [p] = await t.admin('select birthdate::text b from profiles where id=$1', [uid(1)]);
  assert.equal(p.b, '1998-01-01');
});

test('give_consent para cuentas antiguas', async () => {
  await t.admin("update profiles set terms_accepted_at = null, sensitive_consent_at = null, mode = 'ligar', looking_for = '{hombre}' where id=$1", [uid(3)]);
  await rejects(t.as(3, 'select give_consent(false, true)'), 'aceptes');
  await t.as(3, 'select give_consent(true, false)'); // "seguir solo en amistad"
  const [p] = await t.admin('select mode, terms_accepted_at, looking_for from profiles where id=$1', [uid(3)]);
  assert.equal(p.mode, 'amistad');
  assert.ok(p.terms_accepted_at);
  assert.deepEqual(p.looking_for, []);
});

test('RLS: cada uno solo lee su propio perfil, contacto y música', async () => {
  await t.library(1, ARTISTS.indie);
  assert.equal((await t.as(2, 'select * from profiles')).length, 0);
  assert.equal((await t.as(1, 'select * from profiles')).length, 1);
  assert.equal((await t.as(3, 'select * from private_contacts')).length, 1);
  assert.equal((await t.as(3, 'select * from user_artists')).length, 0);
  assert.equal((await t.anon('select * from profiles')).length, 0);
});

test('la biblioteca exige 5 artistas y se sustituye entera', async () => {
  await rejects(t.library(1, ['Uno', 'Dos']), 'al menos 5');
  await t.library(1, ARTISTS.urbano);
  const rows = await t.as(1, 'select artist_name from user_artists order by 1');
  assert.deepEqual(rows.map((r) => r.artist_name), [...ARTISTS.urbano].sort());
});

test('exportar mis datos devuelve todo lo mío', async () => {
  const [{ export_my_data: d }] = await t.as(1, 'select export_my_data()');
  assert.equal(d.perfil.id, uid(1));
  assert.equal(d.instagram, 'ana_ig');
  assert.equal(d.artistas.length, 6);
  for (const k of ['canciones', 'likes_enviados', 'denuncias_hechas', 'partidas']) assert.ok(Array.isArray(d[k]));
});

test('eliminar mi cuenta borra todo en cascada', async () => {
  await t.as(1, 'select delete_my_account()');
  const [c] = await t.admin(`select (select count(*) from auth.users where id=$1)::int u, (select count(*) from profiles where id=$1)::int p,
    (select count(*) from user_artists where user_id=$1)::int a, (select count(*) from private_contacts where user_id=$1)::int c`, [uid(1)]);
  assert.deepEqual(c, { u: 0, p: 0, a: 0, c: 0 });
  await rejects(t.anon('select delete_my_account()'));
});
