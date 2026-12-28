import { expect, test } from './app';

test('create, validate, edit and delete an ingredient', async ({ app, page }) => {
  await app.start();
  await app.tab('Ingredientes');
  await app.tap(/ingrediente$/i);
  await app.tap('Guardar ingrediente');
  await expect(app.field('Nombre')).toBeVisible();
  await app.type('Nombre', 'Papa');
  await app.type('Precio de compra', '1.500');
  // A typed dot is the decimal mark, and the app says so.
  await app.sees(/^Se lee como 1,5\. Para 1\.500, escriba 1500/);
  await app.type('Precio de compra', '900');
  await app.type('Cantidad que trae', '0');
  await app.tap('Guardar ingrediente');
  await expect(app.field('Cantidad que trae')).toBeVisible();
  await app.type('Cantidad que trae', '1');
  await app.type('Merma (opcional)', '100');
  await app.tap('Guardar ingrediente');
  await expect(app.field('Merma (opcional)')).toBeVisible();
  await app.type('Merma (opcional)', '20');
  await app.sees('$\u00A01.125,00');
  await app.tap('Guardar ingrediente');
  await expect(app.button(/^Papa/)).toBeVisible();

  await app.button(/^Papa/).click();
  await app.type('Marca o nota (opcional)', 'Feria');
  await app.back();
  await app.answer('¿Descartar los cambios?', 'Seguir editando');
  await app.tap('Guardar ingrediente');
  await app.sees(/Feria/);
  await app.button(/^Papa/).click();
  await app.tap(/^Eliminar/);
  await app.answer(/^¿Eliminar/, 'Eliminar');
  await expect(app.button(/^Papa/)).toHaveCount(0);
});

test('search, kinds, sorting and an ingredient in use', async ({ app }) => {
  await app.startWithSample();
  await app.tab('Ingredientes');
  await app.sees('7 resultados · Nombre');
  await app.type('Buscar por nombre o nota', 'azucar');
  await app.sees('1 resultado · Nombre');
  await app.type('Buscar por nombre o nota', 'zzz');
  await app.sees(/Sin resultados/);
  await app.tap('Borrar búsqueda');
  await app.tap('Envases');
  await app.sees('1 resultado · Nombre');
  await app.tap('Envases');
  for (const sort of ['Mayor precio de compra', 'Más recientes', 'Nombre']) {
    await app.tap(/^Ordenar\. Actual/);
    await app.tap(sort);
    await app.sees(`7 resultados · ${sort}`);
  }
  await app.button(/^Manteca/).click();
  await app.tap(/^Eliminar/);
  await app.answer('Está en uso', 'Entendido');
});

test('pasting over a selected number reads the whole number', async ({ app, page }) => {
  await app.start();
  await app.tab('Ingredientes');
  await app.tap(/ingrediente$/i);
  const price = app.field('Precio de compra');
  const paste = async (text: string) => {
    await price.press('ControlOrMeta+a');
    await page.keyboard.insertText(text);
  };
  await app.type('Precio de compra', '1');
  await paste('1.500 ');
  await expect(price).toHaveValue('1.500');
  // Without knowing about the selection this looks like deleting the dot.
  await paste('1500');
  await expect(price).toHaveValue('1.500');
  // A keystroke after moving the cursor is not taken for a paste.
  await price.press('ControlOrMeta+a');
  await price.press('End');
  await price.press('Backspace');
  await expect(price).toHaveValue('150');
});
