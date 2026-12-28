import { expect, it } from 'vitest';
import { sampleLibrary } from '@/data/sample';
import { createCostBook, priceRecipe } from './costing';
import { recipeReportHtml, safeFileName } from './report';

it('uses the singular for one portion', () => {
  let id = 0;
  const { recipes, ingredients } = sampleLibrary(() => `i${++id}`, 1e12);
  const recipe = { ...recipes[2]!, portions: 1 };
  const html = recipeReportHtml({
    recipe, cost: createCostBook(ingredients, recipes).recipe(recipe), recipes, ingredients, pricing: priceRecipe(1, 0, 1),
    money: { symbol: '$', decimals: 2 }, photoDataUri: null, date: new Date(),
  });
  expect(html).toContain('1 porción ·');
});

it('escapes user text and shows the totals', () => {
  let id = 0;
  const { recipes, ingredients } = sampleLibrary(() => `i${++id}`, 1e12);
  const recipe = { ...recipes[1]!, name: '<b>Tarta</b>', preparation: '<script>x</script>' };
  const cost = createCostBook(ingredients, recipes).recipe(recipe);
  const html = recipeReportHtml({
    recipe, cost, recipes, ingredients, pricing: priceRecipe(cost.total, 100, 8), money: { symbol: '$', decimals: 2 },
    photoDataUri: null, date: new Date(2026, 0, 5),
  });
  expect(html).not.toMatch(/<script|<b>/);
  expect(html).toContain('Masa dulce');
  expect(html).toContain('Gas y luz');
  expect(html).toContain('05/01/2026');
});

it('builds safe file names', () => {
  expect(safeFileName('Ñoquis / "caseros"?')).toBe('Ñoquis  caseros');
  expect(safeFileName('../..')).toBe('receta');
});
