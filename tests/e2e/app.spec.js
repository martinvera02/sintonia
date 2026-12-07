import { test, expect } from '@playwright/test';
import { mockSupabase, called } from './mock.js';

test.describe('sintonía y matches', () => {
  test('tu mayor sintonía y el ranking', async ({ page }) => {
    await mockSupabase(page);
    await page.goto('/');
    const dial = page.locator('.dial');
    await expect(dial.getByRole('heading', { name: 'Lucía' })).toBeVisible();
    await expect(dial.locator('.dial-score')).toHaveAttribute('aria-label', '91 por ciento de sintonía');
    await expect(dial).toContainText('Os une Triángulo de Amor Bizarro, Vetusta Morla y Carolina Durante.');
    await expect(dial.locator('.dial-highlight')).toHaveText('Solo 3 personas en Madrid tienen «Ruptura» de Triángulo de Amor Bizarro, y dos sois vosotros.');
    await expect(dial).toContainText('Canciones en común: «Ruptura» y «Copenhague».');
    await page.getByRole('button', { name: /Pablo, 27/ }).click();
    await expect(page.getByText('Os une Vetusta Morla y Quevedo.')).toBeVisible();
    await expect(page.getByText('Los dos escucháis a Quevedo.')).toBeVisible(); // masivo: sin presumir de rareza
    await expect(page.locator('.row').filter({ hasText: 'Irene' }).getByRole('button', { name: 'Esperando respuesta' })).toHaveCount(0); // contraída
  });

  test('¿cómo se calcula? explica el porcentaje', async ({ page }) => {
    await mockSupabase(page);
    await page.goto('/');
    await page.locator('.dial').getByRole('button', { name: '¿Cómo se calcula?' }).click();
    const sheet = page.getByRole('dialog', { name: 'Cómo se calcula la sintonía' });
    await expect(sheet.getByRole('heading', { name: 'Qué significa tu 91 %' })).toBeVisible();
    await expect(sheet).toContainText('Lucía y tú tenéis más sintonía que el 91 % de las parejas');
    await sheet.getByRole('button', { name: 'Entendido' }).click();
    await expect(sheet).toHaveCount(0);
  });

  test('toda España: hay que activarlo y es recíproco', async ({ page }) => {
    const state = await mockSupabase(page);
    await page.goto('/');
    await expect(page.locator('.dial')).toContainText('Tu mayor sintonía en Madrid');
    await page.getByRole('button', { name: 'Toda España', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Buscar en toda España' });
    await expect(sheet).toContainText('tú también aparecerás en su ranking');
    await sheet.getByRole('button', { name: 'Aparecer en toda España' }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.locator('.dial')).toContainText('Tu mayor sintonía en España, desde Sevilla');
    await expect(page.getByRole('button', { name: 'Toda España', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.rows')).toContainText('Para amistad, Bizkaia');
    expect(called(state, 'set_national')[0].args).toEqual({ p_on: true });
    expect(called(state, 'find_soulmates').at(-1).args).toEqual({ p_limit: 30, p_scope: 'espana' });

    await page.getByRole('button', { name: 'Dejar de aparecer en toda España' }).click();
    await expect(page.locator('.dial')).toContainText('Tu mayor sintonía en Madrid');
    expect(called(state, 'set_national').at(-1).args).toEqual({ p_on: false });
  });

  test('base de datos sin la migración de España: el ranking sigue funcionando', async ({ page }) => {
    await mockSupabase(page, { legacyDb: true });
    await page.goto('/');
    await expect(page.locator('.dial')).toContainText('Tu mayor sintonía en Madrid');
    await expect(page.locator('.scope-switch')).toHaveCount(0);
  });

  test('toda España: «ahora no» no activa nada', async ({ page }) => {
    const state = await mockSupabase(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Toda España', exact: true }).click();
    await page.getByRole('dialog', { name: 'Buscar en toda España' }).getByRole('button', { name: 'Ahora no' }).click();
    await expect(page.getByRole('button', { name: 'Madrid', exact: true })).toHaveAttribute('aria-pressed', 'true');
    expect(called(state, 'set_national')).toHaveLength(0);
  });

  test('provincia con poca gente: progreso e invitación', async ({ page }) => {
    await mockSupabase(page, { provinceStats: { province: 'Madrid', members: 4, position: 2, goal: 10 } });
    await page.goto('/');
    const card = page.getByRole('region', { name: '4 de 10 personas en Madrid' });
    await expect(card.getByRole('heading', { name: 'Sois 4 en Madrid' })).toBeVisible();
    await expect(card).toContainText('Llegaste en el puesto 2. Faltan 6 personas');
    await expect(card.getByRole('button', { name: 'Invitar a gente de Madrid' })).toBeVisible();
  });

  test('provincia con gente de sobra: sin tarjeta de progreso', async ({ page }) => {
    await mockSupabase(page);
    await page.goto('/');
    await expect(page.locator('.dial')).toBeVisible();
    await expect(page.locator('.province-progress')).toHaveCount(0);
  });

  test('dedicar una canción → match → Instagram', async ({ page }) => {
    const state = await mockSupabase(page);
    await page.goto('/');
    await page.locator('.dial').getByRole('button', { name: 'Quiero conocerle' }).click();
    const sheet = page.getByRole('dialog', { name: 'Conectar' });
    await expect(sheet.getByRole('heading')).toHaveText('Dedícale una canción a Lucía');
    await sheet.getByPlaceholder('Busca en tu música').fill('rupt');
    await sheet.getByRole('option', { name: /Ruptura/ }).click();
    await sheet.getByLabel('Mensaje').fill('¿Concierto juntos?');
    await sheet.getByRole('button', { name: 'Enviar canción' }).click();
    await expect(page.getByRole('dialog', { name: 'Match' })).toBeVisible();
    await expect(page.getByText('Estáis en sintonía')).toBeVisible();
    expect(called(state, 'send_like')[0].args).toEqual({ p_to: 'u-lucia', p_song_key: 'k2', p_message: '¿Concierto juntos?' });
    await page.getByRole('button', { name: 'Ver su Instagram' }).click();
    await expect(page).toHaveURL(/\/matches$/);
    await expect(page.getByRole('link', { name: /@lucia\.mad/ })).toHaveAttribute('href', 'https://instagram.com/lucia.mad');
  });

  test('like sin match marca "esperando respuesta"', async ({ page }) => {
    await mockSupabase(page, { likeIsMatch: false });
    await page.goto('/');
    await page.locator('.dial').getByRole('button', { name: 'Quiero conocerle' }).click();
    await page.getByRole('button', { name: 'Enviar sin canción' }).click();
    await expect(page.locator('.dial').getByRole('button', { name: 'Esperando su respuesta' })).toBeDisabled();
  });

  test('bloquear y denunciar desde el ranking', async ({ page }) => {
    const state = await mockSupabase(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Más opciones para Lucía' }).click();
    const sheet = page.getByRole('dialog', { name: 'Bloquear' });
    await sheet.locator('textarea').fill('Spam');
    await sheet.getByRole('button', { name: 'Bloquear y denunciar' }).click();
    await expect.poll(() => called(state, 'block_user').length).toBe(1);
    expect(called(state, 'block_user')[0].args).toEqual({ p_user: 'u-lucia', p_reason: 'Spam' });
  });

  test('sin nadie en tu provincia: invitar', async ({ page }) => {
    await mockSupabase(page, { soulmates: [] });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Aún no hay nadie en Madrid/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Invitar a gente' })).toBeVisible();
  });

  test('sin nadie en tu provincia y pocos miembros: eres la primera persona', async ({ page }) => {
    await mockSupabase(page, { soulmates: [], provinceStats: { province: 'Madrid', members: 1, position: 1, goal: 10 } });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Eres la primera persona en Madrid' })).toBeVisible();
    await expect(page.getByText('Faltan 9 personas')).toBeVisible();
  });

  test('página de invitación: sintonía entre provincias', async ({ page }) => {
    await mockSupabase(page);
    await page.goto('/s/zz99yy88');
    await expect(page.getByText('Tu sintonía con Nerea')).toBeVisible();
    await expect(page.getByText('26 años, Toledo')).toBeVisible();
    await expect(page.getByText('aunque no viváis en la misma provincia')).toBeVisible();
  });
});

test.describe('juego', () => {
  test('adivinar canciones: aciertos, fallos y resultado', async ({ page }) => {
    const state = await mockSupabase(page);
    await page.goto('/juego/g1');
    await expect(page.getByRole('heading', { name: 'Adivina la canción' })).toBeVisible();
    await page.getByRole('button', { name: 'Empezar a escuchar' }).click();
    await page.getByRole('button', { name: /Copenhague/ }).click();             // ronda 0: correcta (0)
    await expect(page.getByText('¡Acertaste!')).toBeVisible();
    await page.getByRole('button', { name: 'Siguiente canción' }).click();
    await page.getByRole('button', { name: /Malamente/ }).click();              // ronda 1: correcta es 2
    await expect(page.getByText('No era esa')).toBeVisible();
    await expect(page.locator('.option.correct')).toContainText('Ruptura');
    expect(called(state, 'answer_round').map((c) => c.args.p_round)).toEqual([0, 1]);
  });

  test('descubre su música desde un match', async ({ page }) => {
    const state = await mockSupabase(page);
    await page.goto('/matches');
    await page.getByRole('button', { name: 'Descubre la música de Lucía' }).click();
    const sheet = page.getByRole('dialog', { name: 'Música de Lucía' });
    await expect(sheet.getByRole('heading', { name: 'Lo que Lucía te puede descubrir' })).toBeVisible();
    await expect(sheet.locator('section').filter({ hasText: 'De artistas que ya escuchas' })).toContainText('Maldita dulzura');
    await expect(sheet.locator('section').filter({ hasText: 'Algo nuevo para ti' })).toContainText('Una ciudad cualquiera');
    expect(called(state, 'discover_from_match')[0].args).toEqual({ p_other: 'u-lucia' });
  });

  test('descubre su música: ya lo tienes todo', async ({ page }) => {
    await mockSupabase(page, { discover: [] });
    await page.goto('/matches');
    await page.getByRole('button', { name: 'Descubre la música de Lucía' }).click();
    await expect(page.getByText('Ya tienes todo lo que escucha Lucía.')).toBeVisible();
  });

  test('salir de la partida vuelve a matches', async ({ page }) => {
    await mockSupabase(page);
    await page.goto('/juego/g1');
    await page.getByRole('link', { name: 'Salir de la partida' }).click();
    await expect(page).toHaveURL(/\/matches$/);
  });
});

test.describe('perfil y moderación', () => {
  test('tarjeta para historias: se genera la imagen y se puede descargar', async ({ page }) => {
    await mockSupabase(page);
    await page.goto('/');
    await page.locator('.dial-share').getByRole('button').click();
    const img = page.getByRole('dialog', { name: 'Compartir en historias' }).getByAltText('Vista previa de la tarjeta');
    await expect(img).toBeVisible();
    const size = await img.evaluate((el) => [el.naturalWidth, el.naturalHeight]);
    expect(size).toEqual([1080, 1920]);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Descargar' }).click();
    expect((await download).suggestedFilename()).toBe('sintonia-91.png');
  });

  test('perfil: enlace personal, huella sonora y descarga de datos', async ({ page }) => {
    const state = await mockSupabase(page);
    await page.goto('/perfil');
    await expect(page.locator('.share-url')).toContainText('/s/a1b2c3d4');
    await expect(page.locator('.print-cloud')).toContainText('Vetusta Morla');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Descargar', exact: true }).click();
    expect((await download).suggestedFilename()).toMatch(/^sintonia-mis-datos-\d{4}-\d{2}-\d{2}\.json$/);
    expect(called(state, 'export_my_data')).toHaveLength(1);
    await expect(page.getByRole('link', { name: 'Panel de moderación' })).toHaveCount(0);
  });

  test('eliminar cuenta exige escribir "eliminar"', async ({ page }) => {
    const state = await mockSupabase(page);
    await page.goto('/perfil');
    await page.getByRole('button', { name: 'Eliminar cuenta' }).click();
    const sheet = page.getByRole('dialog', { name: 'Eliminar cuenta' });
    const confirm = sheet.getByRole('button', { name: 'Eliminar para siempre' });
    await expect(confirm).toBeDisabled();
    await sheet.getByRole('textbox').fill('eliminar');
    await confirm.click();
    await expect.poll(() => called(state, 'delete_my_account').length).toBe(1);
  });

  test('panel de moderación: métricas, denuncias y suspender', async ({ page }) => {
    const state = await mockSupabase(page, { isAdmin: true });
    await page.goto('/perfil');
    await page.getByRole('link', { name: /Panel de moderación/ }).click();
    await expect(page.getByRole('heading', { name: 'Moderación' })).toBeVisible();
    await expect(page.locator('.stats')).toContainText('37');
    const funnel = page.locator('.funnel');
    await expect(funnel).toContainText('Tienen match');
    await expect(funnel.locator('li').filter({ hasText: 'Tienen match' })).toContainText('20 %');
    await expect(funnel).toContainText('Últimos 7 días: 14 registros, 21 canciones dedicadas, 7 matches y 0 partidas.');
    await expect(page.locator('.report')).toContainText('Mensaje desagradable');
    await page.locator('.report').getByRole('button', { name: 'Suspender' }).click();
    const sheet = page.getByRole('dialog', { name: 'Suspender' });
    await expect(sheet.locator('textarea')).toHaveValue('');
    await sheet.locator('textarea').fill('Mensajes ofensivos');
    await sheet.getByRole('button', { name: 'Suspender' }).click();
    await expect.poll(() => called(state, 'admin_suspend').length).toBe(1);
    expect(called(state, 'admin_suspend')[0].args).toEqual({ p_user: 'u-troll', p_reason: 'Mensajes ofensivos' });
  });

  test('alguien sin permisos no ve el panel', async ({ page }) => {
    await mockSupabase(page, { isAdmin: false });
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Zona de moderación' })).toBeVisible();
    await expect(page.locator('.stats')).toHaveCount(0);
  });
});
