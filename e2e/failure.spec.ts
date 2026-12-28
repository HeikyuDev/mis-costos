import { expect, test } from '@playwright/test';
import { App } from './app';

/** Uses the plain test: here the errors in the console are expected. */
test('when the data cannot be opened it offers a rescue copy, and retrying works', async ({ page }) => {
  let broken = true;
  await page.route('**/*.wasm', (route) => (broken ? route.abort() : route.continue()));
  await page.goto('/');
  const app = new App(page);
  await expect(app.text('No se pudieron abrir los datos')).toBeVisible({ timeout: 30_000 });
  await app.sees(/No desinstale la aplicación/);
  await expect(app.button('Guardar copia de rescate')).toBeVisible();
  await app.noSidewaysScroll();
  broken = false;
  await app.tap('Reintentar');
  await expect(app.button('Crear receta')).toBeVisible({ timeout: 30_000 });
});
