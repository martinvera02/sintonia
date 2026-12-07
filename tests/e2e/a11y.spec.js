import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockSupabase } from './mock.js';

// Auditoría automática de accesibilidad (WCAG 2.1 A y AA) de cada pantalla
const PAGES = [
  ['portada', { loggedIn: false }, '/', '.landing-panel'],
  ['artista', { loggedIn: false }, '/artista/vetusta-morla', '.artist-hero'],
  ['404', { loggedIn: false }, '/nada', '.not-found'],
  ['ranking', {}, '/', '.dial'],
  ['matches', {}, '/matches', '.match-actions'],
  ['perfil', {}, '/perfil', '.print-cloud'],
];

for (const [name, opts, path, ready] of PAGES) {
  test(`accesibilidad: ${name}`, async ({ page }) => {
    await mockSupabase(page, opts);
    await page.goto(path);
    await page.locator(ready).first().waitFor();
    await page.waitForTimeout(2500); // que terminen las animaciones de entrada
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const report = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length}× ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
    expect(report, report.join('\n')).toEqual([]);
  });
}

test('accesibilidad: hojas abiertas (cómo se calcula y dedicar canción)', async ({ page }) => {
  await mockSupabase(page);
  await page.goto('/');
  await page.locator('.dial').getByRole('button', { name: '¿Cómo se calcula?' }).click();
  await page.getByRole('dialog').waitFor();
  await page.waitForTimeout(700);
  let r = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.map((v) => v.id)).toEqual([]);
  await page.getByRole('button', { name: 'Entendido' }).click();
  await page.locator('.dial').getByRole('button', { name: 'Quiero conocerle' }).click();
  await page.getByRole('dialog').waitFor();
  await page.waitForTimeout(700);
  r = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
});
