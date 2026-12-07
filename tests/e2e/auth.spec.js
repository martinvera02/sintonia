import { test, expect } from '@playwright/test';
import { mockSupabase, called } from './mock.js';

test.describe('acceso', () => {
  test('contraseña incorrecta muestra un error en español', async ({ page }) => {
    const state = await mockSupabase(page, { loggedIn: false });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('escucha lo mismo que tú');
    await page.getByLabel('Email').fill('martin@correo.com');
    await page.locator('input[autocomplete="current-password"]').fill('hola1234');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText('Email o contraseña incorrectos.');
    expect(called(state, 'auth:token')[0].args.email).toBe('martin@correo.com');
  });

  test('registro: medidor de fuerza, validaciones y correo de confirmación', async ({ page }) => {
    const state = await mockSupabase(page, { loggedIn: false });
    await page.goto('/');
    await page.getByRole('tab', { name: 'Crear cuenta' }).click();
    const pw = page.locator('input[autocomplete="new-password"]').first();
    const pw2 = page.locator('input[autocomplete="new-password"]').nth(1);
    await expect(pw).toBeVisible(); // espera a que termine la transición entre pestañas
    await page.getByLabel('Email').fill('nuevo@correo.com');
    await pw.fill('corta');
    await expect(page.getByText('Mínimo 8 caracteres')).toBeVisible();
    await pw.fill('Sintonia2026!');
    await expect(page.getByText('Muy buena')).toBeVisible();
    await pw2.fill('Otra2026!');
    await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText('Las contraseñas no coinciden.');
    await pw2.fill('Sintonia2026!');
    await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText('Sintonía es solo para mayores de 18 años.');
    await page.getByText('Tengo 18 años o más.').click();
    await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('aceptar las condiciones');
    await page.getByRole('checkbox', { name: /Acepto las condiciones/ }).check();
    await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('con respeto');
    await page.getByRole('checkbox', { name: /Trataré a los demás con respeto/ }).check();
    await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Confirma tu email' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Reenviar en \d+ s/ })).toBeDisabled();
    expect(called(state, 'auth:signup')).toHaveLength(1);
    expect(called(state, 'auth:signup')[0].args.data).toMatchObject({ age_confirmed: true, community_pledge: true, terms_version: expect.any(String) });
  });

  test('portada: escaparate, preguntas frecuentes y «Empieza ahora» lleva al registro', async ({ page }) => {
    await mockSupabase(page, { loggedIn: false });
    await page.goto('/');
    await expect(page.locator('.phone')).toContainText('Lucía');
    await page.getByRole('tab', { name: 'El juego' }).click();
    await expect(page.locator('.phone')).toContainText('¿Qué canción es?');
    await expect(page.getByText('Personas y datos de ejemplo.')).toBeVisible();
    const faq = page.locator('.lm-faq details').filter({ hasText: '¿Cuándo se comparte mi Instagram?' });
    await faq.locator('summary').click();
    await expect(faq).toContainText('Solo cuando hay match');
    await page.getByRole('button', { name: 'Empieza ahora' }).click();
    await expect(page.getByRole('tab', { name: 'Crear cuenta' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByLabel('Email')).toBeFocused();
  });

  test('recuperar contraseña', async ({ page }) => {
    const state = await mockSupabase(page, { loggedIn: false });
    await page.goto('/');
    await page.getByRole('button', { name: 'He olvidado mi contraseña' }).click();
    await page.getByLabel('Email').fill('martin@correo.com');
    await page.getByRole('button', { name: 'Enviar enlace' }).click();
    await expect(page.getByText('te llegará un enlace')).toBeVisible();
    expect(called(state, 'auth:recover')).toHaveLength(1);
  });

  test('las páginas legales son públicas', async ({ page }) => {
    await mockSupabase(page, { loggedIn: false });
    await page.goto('/');
    await page.getByRole('link', { name: 'Privacidad' }).first().click();
    await expect(page.getByRole('heading', { name: 'Política de privacidad' })).toBeVisible();
    await expect(page.getByText('categoría especial de datos')).toBeVisible();
    await page.getByRole('link', { name: 'Condiciones' }).first().click();
    await expect(page.getByRole('heading', { name: 'Condiciones de uso' })).toBeVisible();
  });

  test('un enlace de invitación personaliza la portada y propone crear cuenta', async ({ page }) => {
    await mockSupabase(page, { loggedIn: false });
    await page.goto('/s/a1b2c3d4');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lucía quiere saber cuánta sintonía tenéis.');
    await expect(page.getByRole('tab', { name: 'Crear cuenta' })).toHaveAttribute('aria-selected', 'true');
  });
});

test.describe('estados de la cuenta', () => {
  test('cuentas antiguas aceptan las condiciones antes de seguir', async ({ page }) => {
    const state = await mockSupabase(page, { profile: { terms_accepted_at: null, sensitive_consent_at: null } });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Antes de seguir' })).toBeVisible();
    await page.getByRole('button', { name: 'Aceptar y continuar' }).click();
    await expect(page.getByRole('alert')).toContainText('aceptar');
    await page.getByRole('checkbox', { name: /Acepto las condiciones/ }).check();
    await page.getByRole('button', { name: 'Seguir solo en modo Amistad' }).click();
    await expect.poll(() => called(state, 'give_consent').length).toBe(1);
    expect(called(state, 'give_consent')[0].args).toEqual({ p_terms: true, p_sensitive: false });
  });

  test('cuenta suspendida', async ({ page }) => {
    await mockSupabase(page, { profile: { suspended_at: '2026-12-06T12:00:00Z', suspension_reason: 'mensajes ofensivos' } });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Tu cuenta está suspendida' })).toBeVisible();
    await expect(page.getByText('Motivo: mensajes ofensivos.')).toBeVisible();
  });

  test('si el perfil no carga, se ofrece reintentar enseguida (no se manda al onboarding)', async ({ page }) => {
    let profileRequests = 0;
    page.on('request', (r) => { if (r.url().includes('/rest/v1/profiles')) profileRequests++; });
    await mockSupabase(page, { profileError: true });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'No llega la señal' })).toBeVisible({ timeout: 3000 });
    expect(profileRequests).toBeLessThanOrEqual(2);
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
    await expect(page.getByText('Preséntate')).toHaveCount(0);
  });

  test('aviso de sin conexión', async ({ page, context }) => {
    await mockSupabase(page);
    await page.goto('/');
    await expect(page.getByText('Tu mayor sintonía')).toBeVisible();
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByText('Sin conexión.')).toBeVisible();
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.getByText('Sin conexión.')).toHaveCount(0);
  });
});

test.describe('páginas públicas de artista', () => {
  test('sin sesión: cifras, provincias, relacionados y llamada a entrar', async ({ page }) => {
    await mockSupabase(page, { loggedIn: false });
    await page.goto('/artista/vetusta-morla');
    await expect(page.getByRole('heading', { name: 'Vetusta Morla', level: 1 })).toBeVisible();
    await expect(page.locator('.artist-hero')).toContainText('23 personas en Sintonía escuchan a Vetusta Morla');
    await expect(page.locator('.artist-provinces')).toContainText('Madrid');
    await expect(page.getByText('Y 4 personas más en otras provincias.')).toBeVisible();
    await expect(page).toHaveTitle('23 personas escuchan a Vetusta Morla | Sintonía');
    await page.getByRole('link', { name: 'Biznaga' }).click();
    await expect(page.getByRole('heading', { name: 'Biznaga', level: 1 })).toBeVisible();
    await expect(page.locator('.artist-hero')).toContainText('Aún somos muy pocos');
    await expect(page.locator('.artist-provinces')).toHaveCount(0);
    await page.getByRole('button', { name: 'Mide tu sintonía con ellas' }).click();
    await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible();
  });

  test('artista desconocido', async ({ page }) => {
    await mockSupabase(page, { loggedIn: false });
    await page.goto('/artista/nadie-conocido');
    await expect(page.getByRole('heading', { name: 'Nadie por aquí' })).toBeVisible();
  });
});

test.describe('404', () => {
  test('sin sesión, una dirección inventada muestra el 404 y vuelve al inicio', async ({ page }) => {
    await mockSupabase(page, { loggedIn: false });
    await page.goto('/esto-no-existe');
    await expect(page.getByRole('heading', { name: 'Esta página no está en sintonía' })).toBeVisible();
    await page.getByRole('link', { name: 'Volver al inicio' }).click();
    await expect(page.getByRole('tab', { name: 'Entrar' })).toBeVisible();
  });

  test('sin sesión, una ruta de la app lleva al acceso (no al 404)', async ({ page }) => {
    await mockSupabase(page, { loggedIn: false });
    await page.goto('/matches');
    await expect(page.getByRole('tab', { name: 'Entrar' })).toBeVisible();
  });

  test('con sesión, el 404 se ve dentro de la app', async ({ page }) => {
    await mockSupabase(page);
    await page.goto('/perfil/nada');
    await expect(page.getByRole('heading', { name: 'Esta página no está en sintonía' })).toBeVisible();
    await expect(page).toHaveTitle('Página no encontrada | Sintonía');
  });
});

