import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, rejects, uid, ARTISTS } from './db.mjs';

let t;

before(async () => {
  t = await createDb();
  await t.user(1, { name: 'Admin', artists: ARTISTS.indie });
  await t.user(2, { name: 'Lucía', artists: ARTISTS.indie });
  await t.user(3, { name: 'Troll', artists: ARTISTS.indie });
  await t.user(4, { name: 'Pablo', artists: ARTISTS.indie });
  await t.makeAdmin(1);
});

test('solo los administradores acceden a la moderación', async () => {
  assert.equal((await t.as(1, 'select is_admin() a'))[0].a, true);
  assert.equal((await t.as(2, 'select is_admin() a'))[0].a, false);
  for (const sql of ['select admin_stats()', 'select * from admin_reports()', "select admin_suspend('" + uid(3) + "','x')",
    "select admin_unsuspend('" + uid(3) + "')", "select admin_delete_user('" + uid(3) + "')", 'select admin_purge_demo()']) {
    await rejects(t.as(2, sql), 'moderación');
  }
  assert.equal((await t.as(2, 'select * from admins')).length, 0, 'la lista de admins no es pública');
});

test('las denuncias llegan con su contexto', async () => {
  await t.as(2, 'select block_user($1,$2)', [uid(3), 'Spam']);
  await t.as(4, 'select block_user($1,$2)', [uid(3), 'Insultos']);
  const rows = await t.as(1, "select * from admin_reports('open')");
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.reported_name === 'Troll' && r.reports_against === 2n || r.reports_against === 2));
  assert.equal(rows[0].reported_instagram, 'user_3');
  const [{ admin_stats: s }] = await t.as(1, 'select admin_stats()');
  assert.equal(s.denuncias_abiertas, 2);
});

test('suspender: desaparece de todo, no puede conectar y cierra sus denuncias', async () => {
  // Troll y Admin tenían match antes
  await t.as(1, 'select send_like($1,null,null)', [uid(3)]);
  await t.as(3, 'select send_like($1,null,null)', [uid(1)]);
  assert.equal((await t.as(1, 'select * from my_matches()')).length, 1);

  await t.as(1, 'select admin_suspend($1,$2)', [uid(3), 'Spam reiterado']);
  assert.equal((await t.as(1, 'select * from my_matches()')).length, 0);
  assert.ok(!(await t.as(1, 'select display_name from find_soulmates()')).some((r) => r.display_name === 'Troll'));
  await rejects(t.as(3, 'select send_like($1,null,null)', [uid(1)]), 'suspendida');
  assert.equal((await t.as(1, "select * from admin_reports('open')")).length, 0);
  assert.equal((await t.as(1, "select * from admin_reports('actioned')")).length, 2);
  const [p] = await t.as(3, 'select suspended_at, suspension_reason from profiles');
  assert.ok(p.suspended_at);
  assert.equal(p.suspension_reason, 'Spam reiterado');
  await rejects(t.as(1, 'select admin_suspend($1,null)', [uid(1)]), 'ti mismo');
});

test('reactivar devuelve a la persona a la app', async () => {
  await t.as(1, 'select admin_unsuspend($1)', [uid(3)]);
  assert.ok((await t.as(1, 'select display_name from find_soulmates()')).some((r) => r.display_name === 'Troll'));
});

test('descartar y reabrir denuncias', async () => {
  const [r] = await t.as(1, "select id from admin_reports('all') limit 1");
  await t.as(1, "select admin_resolve_report($1,'dismissed','Sin pruebas')", [r.id]);
  let [x] = await t.as(1, "select status, resolution_note from admin_reports('all') where id = $1", [r.id]);
  assert.deepEqual(x, { status: 'dismissed', resolution_note: 'Sin pruebas' });
  await t.as(1, "select admin_resolve_report($1,'open',null)", [r.id]);
  [x] = await t.as(1, "select status from admin_reports('all') where id = $1", [r.id]);
  assert.equal(x.status, 'open');
  await rejects(t.as(1, "select admin_resolve_report($1,'inventado',null)", [r.id]), 'Estado');
});

test('borrar cuenta (moderación) y borrar la demo', async () => {
  await rejects(t.as(1, 'select admin_delete_user($1)', [uid(1)]), 'perfil');
  await t.as(1, 'select admin_delete_user($1)', [uid(3)]);
  assert.equal((await t.admin('select count(*)::int n from auth.users where id=$1', [uid(3)]))[0].n, 0);

  await t.admin('update profiles set is_demo = true where id in ($1, $2)', [uid(2), uid(4)]);
  const [{ admin_purge_demo: n }] = await t.as(1, 'select admin_purge_demo()');
  assert.equal(n, 2);
  assert.deepEqual((await t.admin('select display_name from profiles')).map((r) => r.display_name), ['Admin']);
});
