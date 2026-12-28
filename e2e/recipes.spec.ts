import { expect, test } from './app';

test('first recipe from nothing, with a new ingredient', async ({ app, page }) => {
  await app.start();
  await app.sees('Calcule su primera receta');
  await app.tap('Crear receta');
  await app.field('Porciones que rinde').fill('');
  await expect(app.text('—')).toBeVisible();

  await app.tap('Guardar');
  await app.answer('Faltan datos', 'Entendido');
  await app.type('Nombre', 'Pan casero');
  await app.tap('Agregar componente');
  await app.sees('Todavía no hay ingredientes');
  await app.type('Buscar ingrediente o receta', 'Harina');
  await app.tap('Crear «Harina»');
  await expect(app.field('Nombre')).toHaveValue('Harina');
  await app.type('Precio de compra', '1200');
  await expect(app.field('Precio de compra')).toHaveValue('1.200');
  // A double tap must not save twice.
  await app.button('Guardar ingrediente').dblclick();
  await app.type('Cantidad de Harina', '500');
  await expect(page.getByLabel('Cantidad de Harina')).toHaveCount(1);
  await app.tap('Agregar costo');
  await app.type('Concepto', 'Gas');
  await app.type('Importe', '200');
  await app.type('Porciones que rinde', '4');
  await app.type('Ganancia sobre costo', '50');
  await expect(app.text('$\u00A0300,00')).toBeVisible();
  await app.button('Guardar').dblclick();

  await expect(app.button('Editar receta')).toBeVisible();
  for (const amount of ['$\u00A0800,00', '$\u00A01.200,00', '$\u00A0400,00', '$\u00A0300,00']) await app.sees(amount);
  await app.back();
  await expect(app.recipe('Pan casero')).toHaveCount(1);
  await app.sees('1 receta · Precio y costo por porción');
  await page.reload();
  await expect(app.recipe('Pan casero')).toBeVisible({ timeout: 30_000 });
});

test('search, filters, favourites and sorting', async ({ app }) => {
  await app.startWithSample();
  const listed = () => app.order(/\. Precio por porción/);
  expect(await listed()).toEqual(['Masa dulce', 'Panqueques', 'Tarta de limón']);
  await app.type('Buscar receta o categoría', 'LIMON');
  await expect(app.recipe('Panqueques')).toHaveCount(0);
  await app.type('Buscar receta o categoría', 'zzz');
  await app.sees('Sin resultados');
  await app.tap('Quitar filtros');
  await expect(app.recipe('Panqueques')).toBeVisible();
  await app.tap('Desayunos');
  await expect(app.recipe('Masa dulce')).toHaveCount(0);
  await app.tap('Desayunos');
  await app.tap('Marcar Panqueques como favorita');
  await app.tap('Favoritas');
  await expect(app.recipe('Masa dulce')).toHaveCount(0);
  await app.tap('Quitar Panqueques de favoritas');
  await expect(app.recipe('Panqueques')).toHaveCount(0);
  await app.tap('Favoritas');
  for (const [name, first] of [['Mayor costo por porción', 'Masa dulce'], ['Mayor precio por porción', 'Masa dulce'], ['Más recientes', null], ['Nombre', 'Masa dulce']] as const) {
    await app.tap(/^Ordenar\. Actual/);
    await app.tap(name);
    await expect(app.button(`Ordenar. Actual: ${name}`)).toBeVisible();
    if (first) expect((await listed())[0]).toBe(first);
  }
});

test('every action of the recipe menu, and scaling', async ({ app, page }) => {
  await app.startWithSample();
  await app.recipe('Masa dulce').click();
  await app.sees('500 g');
  await app.tap('Más porciones');
  await app.sees('750 g');
  await app.sees('Cantidades para 3. La receta no cambia.');
  await app.tap('Volver a las porciones de la receta');
  await app.tap('Menos porciones');
  await app.sees('250 g');

  await app.tap('Más opciones');
  await app.tap('Eliminar');
  await app.sees(/Se usa en «Tarta de limón»/);
  await app.answer('Está en uso', 'Entendido');

  await page.evaluate(() => { window.print = () => { document.title = 'printed'; }; });
  await app.tap('Más opciones');
  await app.tap('Compartir en PDF');
  await expect(app.button('Más opciones')).toBeEnabled();

  await app.tap('Más opciones');
  await app.tap('Duplicar');
  await expect(page.getByRole('heading', { name: 'Masa dulce (copia)' })).toBeVisible();
  await app.tap('Más opciones');
  await app.tap('Eliminar');
  await app.answer('¿Eliminar «Masa dulce (copia)»?', 'Cancelar');
  await app.tap('Más opciones');
  await app.tap('Eliminar');
  await app.answer('¿Eliminar «Masa dulce (copia)»?', 'Eliminar');
  await expect(app.recipe('Masa dulce')).toBeVisible();
  await expect(app.recipe('Masa dulce \\(copia\\)')).toHaveCount(0);
});

test('editing: totals, removing, emptying and leaving', async ({ app, page }) => {
  await app.startWithSample();
  await app.recipe('Tarta de limón').click();
  await app.tap('Editar receta');
  await app.type('Porciones que rinde', '0');
  await expect(app.text('—')).toBeVisible();
  await app.tap('Guardar');
  await app.answer('Faltan datos', 'Entendido');
  await app.type('Porciones que rinde', '4');
  await app.misses('—');
  await app.tap('200 %');
  await expect(app.field('Ganancia sobre costo')).toHaveValue('200');

  await app.tap('Agregar componente');
  await app.sees('Masa dulce');
  await expect(app.button(/^Tarta de limón/)).toHaveCount(0);
  await app.tap('Recetas');
  await expect(app.button(/^Azúcar/)).toHaveCount(0);
  await app.tap('Recetas');
  await app.tap('Envases');
  await expect(app.button(/^Azúcar/)).toHaveCount(0);
  await app.tap('Cerrar');

  await app.tap('Quitar Azúcar');
  await expect(page.getByLabel('Cantidad de Azúcar')).toHaveCount(0);
  await app.tap('Vaciar');
  await app.answer('¿Vaciar la receta?', 'Cancelar');
  await app.tap('Vaciar');
  await app.answer('¿Vaciar la receta?', 'Vaciar');
  await expect(page.getByLabel('Cantidad de Limón')).toHaveCount(0);

  await app.back();
  await app.answer('¿Descartar los cambios?', 'Seguir editando');
  await expect(app.button('Guardar')).toBeVisible();
  await app.back();
  await app.answer('¿Descartar los cambios?', 'Descartar');
  await app.sees(/Rinde 8 porciones/);
  await app.sees('600 g');
});

test('leaving a half-written ingredient inside a recipe asks first', async ({ app }) => {
  await app.startWithSample();
  await app.tap('Nueva receta');
  await app.tap('Agregar componente');
  await app.tap('Crear ingrediente');
  await app.tap('Volver a la lista');
  await expect(app.button('Crear ingrediente')).toBeVisible();
  await app.tap('Crear ingrediente');
  await app.type('Nombre', 'Coco');
  await app.tap('Volver a la lista');
  await app.answer('¿Descartar el ingrediente?', 'Seguir editando');
  await expect(app.field('Nombre')).toHaveValue('Coco');
  await app.tap('Volver a la lista');
  await app.answer('¿Descartar el ingrediente?', 'Descartar');
  await expect(app.button('Crear ingrediente')).toBeVisible();
});

test('photo: add, keep after saving, remove', async ({ app, page }) => {
  await app.startWithSample();
  await app.recipe('Panqueques').click();
  await app.tap('Editar receta');
  await app.tap('Agregar foto (opcional)');
  const chooser = page.waitForEvent('filechooser');
  await app.tap('Elegir de la galería');
  await (await chooser).setFiles('assets/icon.png');
  await expect(app.button('Cambiar foto')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('recipe-draft'))).toBeNull();
  await app.tap('Guardar');
  await expect(page.getByAltText('Foto de Panqueques').first()).toBeVisible();
  await app.tap('Editar receta');
  await app.tap('Quitar foto');
  await expect(app.button('Agregar foto (opcional)')).toBeVisible();
});

test('a recipe interrupted by the camera comes back', async ({ app, page }) => {
  await app.startWithSample();
  const draft = {
    recipeId: 'interrupted', isNew: true,
    draft: { name: 'Budín', category: '', photo: null, portions: '6', profitPct: '100', preparation: '', favorite: false, items: [], extras: [{ id: 'x', label: 'Gas', amount: '300' }] },
  };
  const store = () => page.evaluate((text) => localStorage.setItem('recipe-draft', text), JSON.stringify(draft));
  const stored = () => page.evaluate(() => localStorage.getItem('recipe-draft'));
  await store();
  await page.reload();
  await expect(app.field('Nombre')).toHaveValue('Budín', { timeout: 30_000 });
  await app.back();
  await app.answer('¿Descartar los cambios?', 'Descartar');
  await expect.poll(stored).toBeNull();

  await store();
  await page.reload();
  await expect(app.field('Nombre')).toHaveValue('Budín', { timeout: 30_000 });
  await app.tap('Guardar');
  await expect(app.button('Editar receta')).toBeVisible();
  expect(await stored()).toBeNull();
});
