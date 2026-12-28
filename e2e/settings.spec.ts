import fs from 'node:fs';
import { expect, test } from './app';

test('theme, currency, decimals and rounding are applied and remembered', async ({ app, page }) => {
  await app.startWithSample();
  await app.tab('Ajustes');
  const textColour = () => page.getByRole('heading', { name: 'Ajustes' }).last().evaluate((node) => getComputedStyle(node).color);
  const seen = new Set<string>();
  for (const theme of ['Claro', 'Oscuro']) {
    await page.getByRole('radio', { name: theme }).click();
    await expect(page.getByRole('radio', { name: theme })).toBeChecked();
    await page.waitForTimeout(300);
    seen.add(await textColour());
  }
  expect(seen.size).toBe(2);
  await app.type('Símbolo de moneda', 'Bs');
  await page.getByRole('radio', { name: '0', exact: true }).click();
  await app.type('Redondear el precio por porción a múltiplos de', '50');
  await app.sees('Siempre hacia arriba, en pasos de Bs\u00A050.');
  await app.tab('Recetas');
  await expect(app.recipe('Tarta de limón')).toHaveAttribute('aria-label', /Bs\u00A02\.200\. /);
  await page.reload();
  await expect(app.recipe('Tarta de limón')).toHaveAttribute('aria-label', /Bs\u00A02\.200\. /, { timeout: 30_000 });
  await app.tab('Ajustes');
  await expect(page.getByRole('radio', { name: 'Oscuro' })).toBeChecked();
  await page.getByRole('radio', { name: 'Sistema' }).click();
  await expect(page.getByRole('radio', { name: 'Sistema' })).toBeChecked();
});

test('backup: export, refuse a damaged file, cancel, and replace', async ({ app, page }, info) => {
  await app.startWithSample();
  await app.tab('Ajustes');
  for (const target of ['Compartir', 'Guardar en una carpeta']) {
    await app.tap('Exportar respaldo');
    const download = page.waitForEvent('download');
    await app.tap(new RegExp(`^${target}`));
    await (await download).saveAs(info.outputPath('backup.json'));
  }
  await app.answer('Respaldo guardado', 'Entendido');
  const backup = JSON.parse(fs.readFileSync(info.outputPath('backup.json'), 'utf8'));
  expect([backup.recipes.length, backup.ingredients.length]).toEqual([3, 7]);

  const choose = async (content: unknown) => {
    fs.writeFileSync(info.outputPath('chosen.json'), typeof content === 'string' ? content : JSON.stringify(content));
    const chooser = page.waitForEvent('filechooser');
    await app.tap('Importar respaldo');
    await (await chooser).setFiles(info.outputPath('chosen.json'));
  };
  for (const bad of ['hola', { ...backup, recipes: [{ ...backup.recipes[0], portions: 0 }] }]) {
    await choose(bad);
    await app.answer('No se puede importar', 'Entendido');
  }
  const smaller = { ...backup, recipes: backup.recipes.filter((recipe: { name: string }) => recipe.name !== 'Panqueques') };
  await choose(smaller);
  await app.sees(/tiene 2 recetas y 7 ingredientes\. Se borrarán 3 recetas/);
  await app.answer('¿Reemplazar todos los datos?', 'Cancelar');
  await app.sees(/^3 recetas y 7 ingredientes/);
  await choose(smaller);
  await app.answer('¿Reemplazar todos los datos?', 'Reemplazar');
  await app.answer('Datos importados', 'Entendido');
  await app.tab('Recetas');
  await expect(app.recipe('Tarta de limón')).toBeVisible();
  await expect(app.recipe('Panqueques')).toHaveCount(0);
});

test('licenses open from settings', async ({ app }) => {
  await app.start();
  await app.tab('Ajustes');
  await app.tap('Licencias de terceros');
  await app.sees(/Native Android libraries/);
});

test('statistics: empty, filled, and after a price change', async ({ app }) => {
  await app.start();
  await app.tab('Estadísticas');
  await app.sees('Aún no hay datos para comparar');
  await app.tab('Recetas');
  await app.tap('Ver con datos de ejemplo');
  await expect(app.recipe('Tarta de limón')).toBeVisible();
  await app.tab('Estadísticas');
  for (const title of ['Qué pesa más en el costo', 'Evolución de precios', 'Mayores aumentos', 'Costo por porción']) await app.sees(title);
  await app.tap('Azúcar');
  await app.tab('Ingredientes');
  await app.button(/^Leche/).click();
  await app.type('Precio de compra', '3200');
  await app.tap('Guardar ingrediente');
  await app.tab('Estadísticas');
  await app.sees('+100 %');
});
