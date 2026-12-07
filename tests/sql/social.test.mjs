import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, rejects, uid, ARTISTS, TRACKS } from './db.mjs';

let t;
const like = (from, to, song = null, msg = null) => t.as(from, 'select send_like($1,$2,$3) as m', [uid(to), song, msg]).then((r) => r[0].m);

before(async () => {
  t = await createDb();
  await t.user(1, { name: 'Martín', gender: 'hombre', mode: 'ambos', looking: ['mujer'], instagram: 'martin_ig', artists: ARTISTS.indie, tracks: TRACKS });
  await t.user(2, { name: 'Lucía', gender: 'mujer', mode: 'ligar', looking: ['hombre'], instagram: 'lucia_ig', artists: ARTISTS.indie, tracks: TRACKS });
  await t.user(3, { name: 'Nerea', province: 'Toledo', instagram: 'nerea_ig', artists: ARTISTS.indie });
});

test('un like no es match hasta que es mutuo; el Instagram solo aparece con match', async () => {
  const songKey = (await t.as(1, 'select track_key from user_tracks limit 1'))[0].track_key;
  assert.equal(await like(1, 2, songKey, 'Esta me recuerda a ti'), false);
  assert.equal((await t.as(2, 'select * from my_matches()')).length, 0);
  assert.equal((await t.as(2, 'select * from likes')).length, 0, 'no puedes ver quién te ha dado like');
  assert.equal(await like(2, 1, null, 'hola'), true);
  const [m] = await t.as(2, 'select * from my_matches()');
  assert.equal(m.display_name, 'Martín');
  assert.equal(m.instagram, 'martin_ig');
  assert.equal(m.their_message, 'Esta me recuerda a ti');
  assert.ok(m.their_song_title.startsWith('Canción'));
});

test('no se puede dar like a uno mismo ni a otra provincia sin invitación', async () => {
  await rejects(like(1, 1), 'ti mismo');
  await rejects(like(1, 3), 'provincia');
});

test('la invitación permite conectar entre provincias', async () => {
  const [{ invite_code: code }] = await t.admin('select invite_code from profiles where id=$1', [uid(1)]);
  const pub = await t.anon('select * from get_invite($1)', [code]);
  assert.deepEqual(pub, [{ display_name: 'Martín', province: 'Madrid' }], 'sin sesión solo se ve nombre y provincia');
  const [{ compare_with_invite: c }] = await t.as(3, 'select compare_with_invite($1)', [code]);
  assert.equal(c.self, false);
  assert.equal(c.display_name, 'Martín');
  assert.ok(c.score > 50);
  assert.equal(await like(3, 1), false);
  assert.equal(await like(1, 3), true, 'ahora sí pueden conectar');
  const [{ compare_with_invite: self }] = await t.as(1, 'select compare_with_invite($1)', [code]);
  assert.equal(self.self, true);
  await rejects(t.as(3, 'select compare_with_invite($1)', ['zzzzzzzz']), 'no existe');
});

test('deshacer: borrar mi like rompe el match', async () => {
  await t.as(3, 'delete from likes where from_user = $1 and to_user = $2', [uid(3), uid(1)]);
  assert.ok(!(await t.as(1, 'select display_name from my_matches()')).some((m) => m.display_name === 'Nerea'));
});

test('límite de 30 likes al día', async () => {
  for (let n = 100; n < 131; n++) await t.user(n, { name: `P${n}`, artists: ARTISTS.indie });
  for (let n = 100; n < 128; n++) await like(1, n); // ya llevaba 2 → 30
  await rejects(like(1, 130), '30 likes');
});

test('bloquear rompe el match y crea la denuncia si hay motivo', async () => {
  await t.as(2, 'select block_user($1, $2)', [uid(1), 'Me molesta']);
  assert.equal((await t.as(1, 'select * from my_matches() where display_name = $1', ['Lucía'])).length, 0);
  const [r] = await t.admin('select reporter, reported, reason, status from reports');
  assert.deepEqual(r, { reporter: uid(2), reported: uid(1), reason: 'Me molesta', status: 'open' });
  await rejects(like(1, 2), 'No disponible');
});
