import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, rejects, uid } from './db.mjs';

let t;
const like = (from, to) => t.as(from, 'select send_like($1, null, null)', [uid(to)]);
const discover = (n, other) => t.as(n, 'select * from discover_from_match($1)', [uid(other)]);

before(async () => {
  t = await createDb();
  // 1 y 2 comparten Vetusta Morla y Rosalía; 2 tiene además Biznaga y Carolina Durante
  await t.user(1, { artists: ['Vetusta Morla', 'Rosalía', 'Quevedo', 'Bad Gyal', 'Love of Lesbian'], tracks: [
    { title: 'Copenhague', artist: 'Vetusta Morla' },
    { title: 'Despechá', artist: 'Rosalía' },
  ] });
  await t.user(2, { artists: ['Vetusta Morla', 'Rosalía', 'Biznaga', 'Carolina Durante', 'Triángulo de Amor Bizarro'], tracks: [
    { title: 'Copenhague', artist: 'Vetusta Morla' },          // ya la tengo
    { title: 'Maldita dulzura', artist: 'Vetusta Morla' },     // artista compartido
    { title: 'Malamente', artist: 'Rosalía' },                 // artista compartido
    { title: 'Una ciudad cualquiera', artist: 'Biznaga' },
    { title: 'Cayetano', artist: 'Carolina Durante' },
    { title: 'La ciudad', artist: 'Carolina Durante' },
    { title: 'Joderse la vida', artist: 'Carolina Durante' },  // tercera del mismo artista: fuera
  ] });
  await t.user(3, { artists: ['Vetusta Morla', 'Rosalía', 'Biznaga', 'Quevedo', 'Bad Gyal'], tracks: [{ title: 'Secreta', artist: 'Biznaga' }] });
  await like(1, 2);
  await like(2, 1);
  await like(1, 3); // sin respuesta
});

test('sin match no se puede ver su música', async () => {
  await rejects(discover(1, 3), 'match');
  await rejects(discover(3, 1), 'match');
  await rejects(t.anon('select * from discover_from_match($1)', [uid(2)]));
});

test('con match: canciones que no tengo, primero de artistas compartidos', async () => {
  const rows = await discover(1, 2);
  const titles = rows.map((r) => r.title);
  assert.ok(!titles.includes('Copenhague'), 'no repite lo que ya tengo');
  assert.deepEqual(new Set(titles.slice(0, 2)), new Set(['Maldita dulzura', 'Malamente']));
  assert.ok(rows.slice(0, 2).every((r) => r.reason === 'shared'));
  assert.ok(rows.slice(2).every((r) => r.reason === 'theirs'));
  assert.equal(rows.filter((r) => r.artist_name === 'Carolina Durante').length, 2, 'máximo dos por artista');
  assert.ok(rows.every((r) => r.deezer_id), 'trae el id para la preview');
});

test('funciona en los dos sentidos', async () => {
  const rows = await discover(2, 1);
  assert.deepEqual(rows.map((r) => r.title), ['Despechá']);
  assert.equal(rows[0].reason, 'shared');
});

test('bloquear corta el acceso', async () => {
  await t.as(2, 'select block_user($1)', [uid(1)]);
  await rejects(discover(1, 2), 'match');
});
