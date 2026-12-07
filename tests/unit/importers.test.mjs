import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, tracksFromCsv } from '../../src/lib/importers.js';

test('parseCsv: comillas, comas dentro de campos, comillas escapadas y BOM', () => {
  const rows = parseCsv('﻿a,b,c\n"x, y","dice ""hola""",z\r\n\n1,2,3');
  assert.deepEqual(rows, [['a', 'b', 'c'], ['x, y', 'dice "hola"', 'z'], ['1', '2', '3']]);
});

test('parseCsv: detecta punto y coma y tabulador como separador', () => {
  assert.deepEqual(parseCsv('a;b\n1;2'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parseCsv('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
});

test('tracksFromCsv: formato Exportify (Spotify) con varios artistas', () => {
  const csv = '"Track URI","Track Name","Artist URI(s)","Artist Name(s)"\n'
    + '"spotify:1","Malamente","spotify:a","ROSALÍA"\n'
    + '"spotify:2","Pa Mí, Pa Ti","spotify:b,spotify:c","Rels B, Bad Bunny"';
  assert.deepEqual(tracksFromCsv(csv), [
    { title: 'Malamente', artists: ['ROSALÍA'] },
    { title: 'Pa Mí, Pa Ti', artists: ['Rels B', 'Bad Bunny'] },
  ]);
});

test('tracksFromCsv: formato TuneMyMusic con punto y coma', () => {
  const csv = 'Track name;Artist name;Album;ISRC\nCopenhague;Vetusta Morla;Un día en el mundo;ES123';
  assert.deepEqual(tracksFromCsv(csv), [{ title: 'Copenhague', artists: ['Vetusta Morla'] }]);
});

test('tracksFromCsv: ignora filas vacías y limita a 500 canciones', () => {
  const rows = Array.from({ length: 700 }, (_, i) => `Canción ${i},Artista ${i % 7}`);
  const csv = `Track Name,Artist Name\n${rows.join('\n')}\n,\n`;
  assert.equal(tracksFromCsv(csv).length, 500);
});

test('tracksFromCsv: errores claros', () => {
  assert.throws(() => tracksFromCsv('solo cabecera'), /vacío/);
  assert.throws(() => tracksFromCsv('Foo,Bar\n1,2'), /columnas/);
});
