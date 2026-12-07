import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, rejects, uid, ARTISTS, TRACKS } from './db.mjs';

let t;
let gameId;

before(async () => {
  t = await createDb();
  await t.user(1, { name: 'Martín', artists: ARTISTS.indie, tracks: TRACKS });
  await t.user(2, { name: 'Lucía', artists: ARTISTS.indie, tracks: TRACKS.map((x, i) => ({ ...x, title: `Otra ${i}`, deezer_id: 5000 + i })) });
  await t.user(3, { name: 'Pablo', artists: ARTISTS.indie, tracks: [] });
});

test('solo se puede retar a un match', async () => {
  await rejects(t.as(1, 'select create_game($1)', [uid(2)]), 'matches');
  await t.as(1, 'select send_like($1,null,null)', [uid(2)]);
  await t.as(2, 'select send_like($1,null,null)', [uid(1)]);
  [{ create_game: gameId }] = await t.as(1, 'select create_game($1)', [uid(2)]);
  assert.ok(gameId);
});

test('hacen falta al menos 5 canciones con audio entre los dos', async () => {
  await t.admin('delete from user_tracks where user_id = any($1)', [[uid(1)]]);
  await t.as(1, 'select send_like($1,null,null)', [uid(3)]);
  await t.as(3, 'select send_like($1,null,null)', [uid(1)]);
  await rejects(t.as(1, 'select create_game($1)', [uid(3)]), 'suficientes canciones');
});

test('las respuestas correctas nunca llegan al cliente', async () => {
  const [{ get_game: g }] = await t.as(2, 'select get_game($1)', [gameId]);
  assert.equal(g.rounds.length, 10);
  assert.ok(g.rounds.every((r) => !('answer' in r) && r.options.length >= 2 && r.deezer_id));
  assert.equal((await t.as(2, 'select * from games')).length, 0, 'la tabla games no se puede leer directamente');
  await rejects(t.as(3, 'select get_game($1)', [gameId]), 'no encontrada');
});

test('se responde en orden, sin repetir, y la puntuación cuadra', async () => {
  const [{ rounds }] = await t.admin('select rounds from games where id = $1', [gameId]);
  await rejects(t.as(1, 'select answer_round($1, 3, 0)', [gameId]), 'fuera de orden');
  let expected = 0;
  for (let i = 0; i < rounds.length; i++) {
    const correct = i % 2 === 0;
    const choice = correct ? rounds[i].answer : (rounds[i].answer + 1) % rounds[i].options.length;
    if (correct) expected++;
    const [{ answer_round: r }] = await t.as(1, 'select answer_round($1,$2,$3)', [gameId, i, choice]);
    assert.equal(r.correct, correct);
    assert.equal(r.answer, rounds[i].answer);
    assert.equal(r.finished, i === rounds.length - 1);
  }
  await rejects(t.as(1, 'select answer_round($1, 0, 0)', [gameId]), 'terminado');
  const [{ get_game: g }] = await t.as(1, 'select get_game($1)', [gameId]);
  assert.equal(g.my_score, expected);
  assert.equal(g.my_finished, true);
  assert.equal(g.rival_finished, false);
});

test('tiempo agotado (-1) cuenta como fallo', async () => {
  const [{ answer_round: r }] = await t.as(2, 'select answer_round($1, 0, -1)', [gameId]);
  assert.equal(r.correct, false);
});

test('my_games muestra el estado de cada partida', async () => {
  const [g] = await t.as(2, 'select * from my_games()');
  assert.equal(g.rival_name, 'Martín');
  assert.equal(g.my_finished, false);
  assert.equal(g.rival_finished, true);
  assert.equal(g.total, 10);
});
