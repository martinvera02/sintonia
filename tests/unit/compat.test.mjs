import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highlightText, sharedTracksText, trackText, joinList } from '../../src/lib/compat.js';

const RUPTURA = 'Ruptura — Triángulo de Amor Bizarro';

test('trackText y joinList', () => {
  assert.equal(trackText(RUPTURA), '«Ruptura» de Triángulo de Amor Bizarro');
  assert.equal(trackText('Sin artista'), '«Sin artista»');
  assert.equal(joinList(['A']), 'A');
  assert.equal(joinList(['A', 'B', 'C']), 'A, B y C');
  assert.equal(joinList([]), '');
});

test('canción que solo tenéis vosotros dos en la provincia', () => {
  assert.equal(highlightText({ kind: 'track', label: RUPTURA, listeners: 2, scope: 'Madrid' }),
    'Solo vosotros dos tenéis «Ruptura» de Triángulo de Amor Bizarro en Madrid.');
});

test('artista raro: cuenta personas e incluye que dos sois vosotros', () => {
  assert.equal(highlightText({ kind: 'artist', label: 'Hinds', listeners: 3, scope: 'Madrid' }),
    'Solo 3 personas en Madrid escuchan a Hinds, y dos sois vosotros.');
});

test('entre provincias se habla de toda Sintonía', () => {
  assert.equal(highlightText({ kind: 'track', label: RUPTURA, listeners: 5, scope: null }),
    'Solo 5 personas en Sintonía tienen «Ruptura» de Triángulo de Amor Bizarro, y dos sois vosotros.');
});

test('si es algo masivo no se presume de rareza', () => {
  assert.equal(highlightText({ kind: 'artist', label: 'Bad Bunny', listeners: 40, scope: 'Madrid' }), 'Los dos escucháis a Bad Bunny.');
  assert.equal(highlightText({ kind: 'track', label: RUPTURA, listeners: 13, scope: 'Madrid' }),
    'Los dos tenéis «Ruptura» de Triángulo de Amor Bizarro.');
});

test('sin dato destacado no hay frase', () => {
  assert.equal(highlightText(null), '');
  assert.equal(highlightText({ kind: 'artist', label: '' }), '');
});

test('canciones en común', () => {
  assert.equal(sharedTracksText([]), '');
  assert.equal(sharedTracksText([RUPTURA]), 'Canción en común: «Ruptura».');
  assert.equal(sharedTracksText([RUPTURA, 'Copenhague — Vetusta Morla']), 'Canciones en común: «Ruptura» y «Copenhague».');
});
