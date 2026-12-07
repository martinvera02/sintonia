// Genera public/og.png (portada) y ejemplos de artista en /tmp para revisarlos
import { writeFileSync } from 'node:fs';
import { artistCard, homeCard, render } from '../api/_og.js';
const save = async (el, path) => writeFileSync(path, await render(el));
await save(homeCard(), 'public/og.png');
await save(artistCard({ name: 'Vetusta Morla', listeners: 23, few: false }), '/tmp/og-artist.png');
await save(artistCard({ name: 'Triángulo de Amor Bizarro', listeners: 6, few: false }), '/tmp/og-artist-long.png');
await save(artistCard({ name: 'Los Chichos', few: true }), '/tmp/og-few.png');
console.log('ok');
