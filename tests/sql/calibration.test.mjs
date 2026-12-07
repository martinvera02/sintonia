import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, rejects, uid } from './db.mjs';

// Población en Granada: 40 personas con gustos solapados en distinto grado
const POOL = Array.from({ length: 30 }, (_, i) => `Artista ${i}`);
let t;

const rawOf = async (a, b) => (await t.admin('select score from pair_similarity($1, $2)', [uid(a), uid(b)]))[0].score;

before(async () => {
  t = await createDb();
  for (let n = 1; n <= 40; n++) {
    // cada persona escucha una "ventana" de 8 artistas: vecinos cercanos comparten mucho, lejanos nada
    const start = (n * 3) % 22;
    await t.user(n, { name: `P${String(n).padStart(2, '0')}`, province: 'Granada', mode: 'amistad', artists: POOL.slice(start, start + 8) });
  }
});

test('con pocas parejas no se calibra: se muestra la sintonía bruta', async () => {
  const fresh = await createDb();
  await fresh.user(1, { province: 'Soria', artists: POOL.slice(0, 6) });
  await fresh.user(2, { province: 'Soria', artists: POOL.slice(2, 8) });
  const [{ refresh_calibration: r }] = await fresh.admin('select refresh_calibration(true)');
  assert.equal(r.reason, 'pocas parejas');
  const [row] = await fresh.as(1, 'select score from find_soulmates()');
  const [{ score: raw }] = await fresh.admin('select score from pair_similarity($1,$2)', [uid(1), uid(2)]);
  assert.equal(row.score, raw);
});

test('la calibración se construye y es monótona entre 1 y 99', async () => {
  const [{ refresh_calibration: r }] = await t.admin('select refresh_calibration(true)');
  assert.ok(r.pairs >= 30, `parejas comparables: ${r.pairs}`);
  const rows = await t.admin('select raw, pct from private.calibration order by raw');
  assert.equal(rows.length, 101);
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i].pct >= rows[i - 1].pct, `no monótona en raw=${rows[i].raw}`);
  assert.ok(rows.every((r) => r.pct >= 1 && r.pct <= 99));
});

test('el ranking mantiene el orden de la sintonía bruta y muestra el percentil', async () => {
  const list = await t.as(1, 'select user_id, display_name, score from find_soulmates(50)');
  assert.ok(list.length > 3);
  const cal = Object.fromEntries((await t.admin('select raw, pct from private.calibration')).map((r) => [r.raw, r.pct]));
  const raws = [];
  for (const r of list) {
    const n = Number(r.display_name.slice(1));
    const raw = await rawOf(1, n);
    raws.push(raw);
    assert.equal(r.score, cal[raw], `${r.display_name}: raw ${raw} → ${cal[raw]}, mostrado ${r.score}`);
  }
  assert.deepEqual(raws, [...raws].sort((a, b) => b - a), 'ordenado por sintonía bruta');
});

test('tu mejor sintonía queda en el cuartil alto y una bruta media sube', async () => {
  const [best] = await t.as(1, 'select score from find_soulmates(1)');
  assert.ok(best.score >= 75, `la mejor pareja debería estar en el cuartil alto (${best.score})`);
  // la mediana de las parejas pasa a mostrarse como ~50 %, no como su valor bruto
  const [{ m }] = await t.admin('select min(raw) as m from private.calibration where pct >= 50');
  const [{ pct }] = await t.admin('select pct from private.calibration where raw = $1', [m]);
  assert.ok(pct >= 50 && pct <= 60, `mediana calibrada: ${pct}`);
});

test('ranking e invitación siguen dando el mismo porcentaje', async () => {
  const [best] = await t.as(1, 'select user_id, score from find_soulmates(1)');
  const [{ invite_code: code }] = await t.admin('select invite_code from profiles where id = $1', [best.user_id]);
  const [{ compare_with_invite: c }] = await t.as(1, 'select compare_with_invite($1)', [code]);
  assert.equal(c.score, best.score);
});

test('desde la API pública no se puede forzar el recálculo (límite de 6 h)', async () => {
  const [{ refresh_calibration: anon }] = await t.anon('select refresh_calibration(true)');
  assert.equal(anon.reason, 'reciente');
  const [{ refresh_calibration: user }] = await t.as(2, 'select refresh_calibration(true)');
  assert.equal(user.reason, 'reciente');
  await t.makeAdmin(3);
  const [{ refresh_calibration: admin }] = await t.as(3, 'select refresh_calibration(true)');
  assert.ok(admin.pairs >= 30, 'un administrador sí puede forzarlo');
});

test('pasadas 6 h, el cron (anónimo) recalcula', async () => {
  await t.admin("update private.calibration_meta set refreshed_at = now() - interval '7 hours'");
  const [{ refresh_calibration: r }] = await t.anon('select refresh_calibration()');
  assert.ok(r.pairs >= 30);
});

test('la tabla de calibración no es accesible desde la app', async () => {
  await rejects(t.anon('select * from private.calibration'));
  await rejects(t.as(1, 'select * from private.calibration'));
  await rejects(t.as(1, 'select private.calibrated(50)'));
});
