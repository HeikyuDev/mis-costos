import { type App, expect, test } from './app';

/** Every main screen, in the order a person would walk through them. */
async function walk(app: App, check: () => Promise<void>) {
  await app.startWithSample();
  await check();
  await app.recipe('Tarta de limón').click();
  await expect(app.button('Editar receta')).toBeVisible();
  await check();
  await app.tap('Editar receta');
  await expect(app.button('Guardar')).toBeVisible();
  await check();
  await app.tap('Agregar componente');
  await expect(app.button('Crear ingrediente')).toBeVisible();
  await check();
  await app.tap('Crear ingrediente');
  await expect(app.button('Guardar ingrediente')).toBeVisible();
  await check();
  await app.tap('Volver a la lista');
  await app.tap('Cerrar');
  await app.back();
  await expect(app.button('Editar receta')).toBeVisible();
  await app.back();
  for (const tab of ['Ingredientes', 'Estadísticas', 'Ajustes']) {
    await app.tab(tab);
    await expect(app.page.getByRole('heading', { name: tab }).filter({ visible: true }).first()).toBeVisible();
    await check();
  }
}

test('nothing is wider than the screen', async ({ app }) => {
  await walk(app, () => app.noSidewaysScroll());
});

/** The browser ignores Android's font size, so this enlarges the rendered text by hand. */
test('large text keeps the main buttons on screen', async ({ app, page }) => {
  await walk(app, async () => {
    await page.evaluate(() => {
      for (const node of document.querySelectorAll<HTMLElement>('[dir="auto"], input, textarea')) {
        if (node.dataset.enlarged) continue;
        const style = getComputedStyle(node);
        node.dataset.enlarged = 'yes';
        node.style.fontSize = `${parseFloat(style.fontSize) * 1.3}px`;
        if (style.lineHeight !== 'normal') node.style.lineHeight = `${parseFloat(style.lineHeight) * 1.3}px`;
      }
    });
    await app.noSidewaysScroll();
    const width = page.viewportSize()!.width;
    const outside = await page.getByRole('button').filter({ visible: true }).evaluateAll((nodes, limit) => nodes
      .filter((node) => {
        // Chips live in strips that scroll sideways on purpose.
        for (let parent = node.parentElement; parent; parent = parent.parentElement) {
          if (['auto', 'scroll'].includes(getComputedStyle(parent).overflowX) && parent.scrollWidth > parent.clientWidth) return false;
        }
        const box = node.getBoundingClientRect();
        return box.left < -1 || box.right > limit + 1;
      })
      .map((node) => node.getAttribute('aria-label') ?? node.textContent), width);
    expect(outside).toEqual([]);
  });
});
