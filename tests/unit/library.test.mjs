import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, buildLibrary, mapLimit, rateLimit } from '../../api/_lib.js';

test('normalize: mayúsculas, tildes y espacios', () => {
  assert.equal(normalize('  ROSALÍA '), 'rosalia');
  assert.equal(normalize('Triángulo   de Amor  Bizarro'), 'triangulo de amor bizarro');
  assert.equal(normalize(), '');
});

test('buildLibrary: une variantes del mismo artista y pesa con logaritmo', () => {
  const lib = buildLibrary([
    { title: 'Malamente', artists: ['ROSALÍA'] },
    { title: 'Bizcochito', artists: ['Rosalia'] },
    { title: 'Despechá', artists: ['Rosalía'] },
    { title: 'Copenhague', artists: ['Vetusta Morla'] },
  ]);
  const rosalia = lib.artists.find((a) => a.key === 'rosalia');
  assert.equal(rosalia.weight, Math.round((1 + Math.log(3)) * 1000) / 1000);
  assert.equal(lib.artists.find((a) => a.key === 'vetusta morla').weight, 1);
  assert.equal(lib.artists[0].key, 'rosalia', 'ordenados por peso');
});

test('buildLibrary: canciones duplicadas se cuentan una vez', () => {
  const lib = buildLibrary([
    { title: 'Malamente', artists: ['Rosalía'] },
    { title: 'MALAMENTE', artists: ['ROSALÍA'] },
  ]);
  assert.equal(lib.tracks.length, 1);
  assert.equal(lib.tracks[0].key, 'malamente|rosalia');
});

test('buildLibrary: con pesos de Last.fm usa esos pesos', () => {
  const lib = buildLibrary([{ title: 'X', artists: ['A'] }], new Map([['A', 3.5], ['B', 1.2]]));
  assert.deepEqual(lib.artists.map((a) => [a.name, a.weight]), [['A', 3.5], ['B', 1.2]]);
});

test('buildLibrary: máximo 300 canciones y 200 artistas', () => {
  const tracks = Array.from({ length: 400 }, (_, i) => ({ title: `T${i}`, artists: [`Artista ${i}`] }));
  const lib = buildLibrary(tracks);
  assert.equal(lib.tracks.length, 300);
  assert.equal(lib.artists.length, 200);
});

test('mapLimit: respeta la concurrencia y convierte errores en null', async () => {
  let running = 0;
  let peak = 0;
  const out = await mapLimit([1, 2, 3, 4, 5, 6], 2, async (x) => {
    running++; peak = Math.max(peak, running);
    await new Promise((r) => setTimeout(r, 5));
    running--;
    if (x === 4) throw new Error('falla');
    return x * 10;
  });
  assert.equal(peak, 2);
  assert.deepEqual(out, [10, 20, 30, null, 50, 60]);
});

test('rateLimit: corta al superar el máximo por IP', () => {
  const req = (ip) => ({ headers: { 'x-forwarded-for': `${ip}, 10.0.0.1` }, socket: {} });
  for (let i = 0; i < 3; i++) assert.equal(rateLimit(req('1.1.1.1'), { max: 3, windowMs: 60000 }).ok, true);
  const blocked = rateLimit(req('1.1.1.1'), { max: 3, windowMs: 60000 });
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryIn >= 1);
  assert.equal(rateLimit(req('2.2.2.2'), { max: 3, windowMs: 60000 }).ok, true, 'otra IP no se ve afectada');
});
