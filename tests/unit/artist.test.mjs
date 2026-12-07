import { test } from 'node:test';
import assert from 'node:assert/strict';
import { artistSlug } from '../../src/lib/artist.js';

test('slug igual que en la base de datos', () => {
  assert.equal(artistSlug('Vetusta Morla'), 'vetusta-morla');
  assert.equal(artistSlug('Rosalía'), 'rosalia');
  assert.equal(artistSlug('AC/DC'), 'ac-dc');
  assert.equal(artistSlug('  Hall & Oates '), 'hall-oates');
  assert.equal(artistSlug('Mariya Takeuchi'), 'mariya-takeuchi');
});
