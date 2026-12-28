import { describe, expect, it } from 'vitest';
import { parseBackup, serializeBackup, type Backup } from './backup';
import { createCostBook, createsCycle, inUseMessage, priceRecipe, unitCost } from './costing';
import { emptyIngredientDraft, emptyRecipeDraft, recipeToDraft, validateIngredient, validateRecipe } from './drafts';
import { editNumber, formatMoney, formatNumber, formatUnitMoney, parseNumber, roundTo, toNumberInput } from './numbers';
import { categoriesOf, filterIngredients, filterRecipes, matches } from './search';
import { computeStats, priceSeries } from './stats';
import { DEFAULT_SETTINGS, type Ingredient, type Recipe, type RecipeItem } from './types';
import { areCompatible, toBase } from './units';

const ingredient = (id: string, over: Partial<Ingredient> = {}): Ingredient => ({
  id, name: id, kind: 'ingredient', price: 1000, quantity: 1, unit: 'kg', wastePct: 0, note: '',
  createdAt: 1, updatedAt: 1, ...over,
});
const recipe = (id: string, items: RecipeItem[] = [], over: Partial<Recipe> = {}): Recipe => ({
  id, name: id, category: '', photo: null, portions: 1, profitPct: 0, preparation: '', favorite: false,
  items, extras: [], createdAt: 1, updatedAt: 1, ...over,
});
const uses = (ingredientId: string, quantity: number, unit: 'g' | 'kg' | 'ml' = 'g'): RecipeItem => ({
  id: `${ingredientId}-${quantity}`, type: 'ingredient', ingredientId, quantity, unit,
});
const sub = (recipeId: string, portions = 1): RecipeItem => ({ id: `sub-${recipeId}`, type: 'recipe', recipeId, portions });

/** Feeds characters one at a time, as a keyboard does. '<' is backspace. */
const type = (keys: string, start = '') =>
  [...keys].reduce((shown, key) => editNumber(shown, key === '<' ? shown.slice(0, -1) : shown + key), start);

describe('number input', () => {
  it.each([
    ['1500', '1.500', 1500],
    ['1234567', '1.234.567', 1234567],
    ['1500.5', '1.500,5', 1500.5],
    ['1500,75', '1.500,75', 1500.75],
    ['0.5', '0,5', 0.5],
    [',5', '0,5', 0.5],
    ['007', '7', 7],
    ['1.2.3', '1,23', 1.23],
    ['12a', '12', 12],
    ['1500<', '150', 150],
    ['1.500', '1,500', 1.5],
  ])('typing %s shows %s', (keys, shown, value) => {
    expect(type(keys)).toBe(shown);
    expect(parseNumber(shown)).toBe(value);
  });
  it('edits in the middle of the text', () => {
    expect(editNumber('1.500', '1.2500')).toBe('12.500');
    expect(editNumber('1.500', '1500')).toBe('500');
    expect(editNumber('1.500,25', '1.500.,25')).toBe('1.500,25');
    expect(editNumber('1.500', '')).toBe('');
  });
  it.each([
    ['1500', '1.500'], ['1.500', '1.500'], ['1.5', '1,5'], ['0.125', '0,125'], ['1.234,56', '1.234,56'],
    ['1,234.56', '1.234,56'], ['$ 2.000.000', '2.000.000'],
  ])('pasting %s gives %s', (pasted, shown) => expect(editNumber('', pasted)).toBe(shown));
  it('round-trips stored values', () => {
    for (const value of [0, 0.5, 1500, 845120.75, 1234567.891]) expect(parseNumber(toNumberInput(value))).toBe(value);
  });
  it('rejects text without digits', () => {
    for (const value of ['', ',', '.', '-5', 'abc', '1,2,3']) expect(parseNumber(value)).toBeNull();
  });
});

describe('number display', () => {
  it('formats', () => {
    expect(formatNumber(1234567.891)).toBe('1.234.567,89');
    expect(formatNumber(1000)).toBe('1.000');
    expect(formatNumber(-0.001)).toBe('0');
    expect(roundTo(1.005, 2)).toBe(1.01);
    expect(formatMoney(1500, { symbol: '$', decimals: 2 })).toBe('$\u00A01.500,00');
    expect(formatMoney(-1500, { symbol: '', decimals: 0 })).toBe('-1.500');
    expect(formatUnitMoney(0.0125, { symbol: '$', decimals: 0 })).toBe('$\u00A00,0125');
  });
});

describe('units and unit cost', () => {
  it('converts within a dimension only', () => {
    expect(toBase(1.5, 'kg')).toBe(1500);
    expect(toBase(2, 'cup')).toBe(toBase(32, 'tbsp'));
    expect(toBase(1, 'dozen')).toBe(12);
    expect(toBase(1, 'lb')).toBeCloseTo(453.592, 3);
    expect(areCompatible('kg', 'g')).toBe(true);
    expect(areCompatible('kg', 'l')).toBe(false);
  });
  it('charges the waste to the usable part', () => {
    expect(unitCost(ingredient('a'))).toBe(1);
    expect(unitCost(ingredient('a', { wastePct: 20 }))).toBe(1.25);
  });
});

describe('recipe cost', () => {
  const flour = ingredient('flour', { price: 1200 });
  const base = recipe('base', [uses('flour', 500)], { portions: 4, profitPct: 300, extras: [{ id: 'x', label: 'Gas', amount: 200 }] });
  it('buys in kilos and uses grams', () => {
    const cost = createCostBook([flour], []).recipe(base);
    expect(cost).toMatchObject({ itemsCost: 600, extrasCost: 200, total: 800, hasProblems: false });
  });
  it('adds sub-recipes at cost, without their profit', () => {
    const cake = recipe('cake', [sub('base', 2), uses('flour', 0.1, 'kg')]);
    const book = createCostBook([flour], [base, cake]);
    expect(book.recipe(cake).total).toBe(520);
    expect(book.ingredientShares(cake).get('flour')).toBeCloseTo(420);
  });
  it('flags missing and incompatible items', () => {
    const broken = createCostBook([flour], []).recipe(recipe('r', [uses('gone', 1), uses('flour', 1, 'ml')]));
    expect(broken.items.map((entry) => entry.problem)).toEqual(['missing', 'incompatible']);
    expect(broken.hasProblems).toBe(true);
  });
  it('survives cycles and detects them before saving', () => {
    const a = recipe('a', [sub('b'), uses('flour', 100)]);
    const b = recipe('b', [sub('a')]);
    expect(createCostBook([flour], [a, b]).recipe(a)).toMatchObject({ total: 120, hasProblems: true });
    expect(createCostBook([flour], [a, b]).ingredientShares(a).get('flour')).toBe(120);
    expect(createsCycle([a, recipe('b')], 'b', 'a')).toBe(true);
    expect(createsCycle([a], 'a', 'a')).toBe(true);
    expect(createsCycle([recipe('a'), recipe('b')], 'a', 'b')).toBe(false);
  });
});

it('names the recipes that block a deletion', () => {
  expect(inUseMessage('ingredient', ['Pan'])).toBe('Se usa en «Pan». Quítelo de esa receta antes de eliminarlo.');
  expect(inUseMessage('recipe', ['Pan', 'Flan'])).toBe('Se usa en «Pan», «Flan». Quítela de esas recetas antes de eliminarla.');
});

describe('pricing', () => {
  it('applies the profit on top of the cost', () => {
    const result = priceRecipe(1234.56, 120, 12);
    expect(result.total).toBeCloseTo(2716.032, 6);
    expect(roundTo(result.portionPrice, 2)).toBe(226.34);
    expect(result.markupPct).toBeCloseTo(120);
    expect(result.marginPct).toBeCloseTo(54.545, 3);
  });
  it('rounds the portion up and keeps every figure consistent', () => {
    const result = priceRecipe(1000, 50, 7, 50);
    expect(result.portionPrice).toBe(250);
    expect(result.total).toBe(1750);
    expect(result.profit).toBe(750);
    expect(result.markupPct).toBe(75);
  });
  it('rounds up even a cent above a multiple', () => {
    expect(priceRecipe(300.01, 0, 1, 50).portionPrice).toBe(350);
  });
  it('does not jump when already on a multiple', () => {
    expect(priceRecipe(300, 0, 1, 100).portionPrice).toBe(300);
    expect(priceRecipe(0.3, 0, 3, 0.1).portionPrice).toBeCloseTo(0.1);
    expect(priceRecipe(0, 50, 0, 10).portionPrice).toBe(0);
  });
});

describe('search', () => {
  it('ignores accents, case and word order', () => {
    expect(matches('azucar IMPALPABLE', 'Impalpable azúcar')).toBe(true);
    expect(matches('', 'x')).toBe(true);
    expect(matches('sal', 'Azúcar')).toBe(false);
  });
  it('filters and sorts', () => {
    const entries = [
      { recipe: recipe('Ñoquis', [], { category: 'Pastas', favorite: true }), portionCost: 5, portionPrice: 9 },
      { recipe: recipe('Flan', [], { category: 'postres' }), portionCost: 7, portionPrice: 8 },
      { recipe: recipe('Budín', [], { category: 'Postres', updatedAt: 9 }), portionCost: 1, portionPrice: 2 },
    ];
    const names = (over: object) =>
      filterRecipes(entries, { query: '', category: null, favoritesOnly: false, sort: 'name', ...over }).map((e) => e.recipe.name);
    expect(names({})).toEqual(['Budín', 'Flan', 'Ñoquis']);
    expect(names({ sort: 'cost' })).toEqual(['Flan', 'Ñoquis', 'Budín']);
    expect(names({ sort: 'price' })[0]).toBe('Ñoquis');
    expect(names({ sort: 'recent' })[0]).toBe('Budín');
    expect(names({ category: 'Postres' })).toHaveLength(2);
    expect(names({ favoritesOnly: true })).toEqual(['Ñoquis']);
    expect(categoriesOf(entries.map((e) => e.recipe))).toEqual(['Pastas', 'postres']);
    const stock = [ingredient('Sal'), ingredient('Caja', { kind: 'packaging', note: 'Marca Ñandú' })];
    expect(filterIngredients(stock, { query: 'nandu', kind: null, sort: 'name' })).toHaveLength(1);
    expect(filterIngredients(stock, { query: '', kind: 'packaging', sort: 'price' })).toHaveLength(1);
  });
});

describe('forms', () => {
  it('validates ingredients', () => {
    const bad = validateIngredient({ ...emptyIngredientDraft(), quantity: '0', wastePct: '100' });
    expect(bad.ok ? [] : Object.keys(bad.errors).sort()).toEqual(['name', 'price', 'quantity', 'wastePct']);
    const good = validateIngredient({ ...emptyIngredientDraft(' Harina '), price: '1.500' });
    expect(good).toMatchObject({ ok: true, value: { name: 'Harina', price: 1500, wastePct: 0 } });
  });
  it('validates recipes', () => {
    const draft = { ...emptyRecipeDraft(), name: 'Pan', items: [{ id: 'i', type: 'ingredient' as const, ingredientId: 'a', quantity: '', unit: 'g' as const }] };
    expect(validateRecipe(draft, [ingredient('a')])).toMatchObject({ ok: false, errors: { 'item:i': expect.any(String) } });
    draft.items[0]!.quantity = '250';
    expect(validateRecipe(draft, [ingredient('a')]).ok).toBe(true);
    expect(validateRecipe(draft, [ingredient('a', { unit: 'l' })]).ok).toBe(false);
    const saved = recipe('r', [uses('a', 1500)], { portions: 12, profitPct: 60 });
    expect(validateRecipe(recipeToDraft(saved), [ingredient('a')])).toMatchObject({ ok: true, value: { portions: 12, profitPct: 60, items: saved.items } });
  });
});

describe('statistics', () => {
  const milk = ingredient('milk', { unit: 'l' });
  const flour = ingredient('flour');
  const history = [
    { ingredientId: 'flour', unitCost: 1, dimension: 'mass' as const, recordedAt: 1 },
    { ingredientId: 'flour', unitCost: 1.5, dimension: 'mass' as const, recordedAt: 2 },
    { ingredientId: 'milk', unitCost: 9, dimension: 'count' as const, recordedAt: 1 },
    { ingredientId: 'milk', unitCost: 1, dimension: 'volume' as const, recordedAt: 2 },
  ];
  it('is safe without data', () => {
    expect(computeStats({ ingredients: [], recipes: [], priceHistory: [] }, 0)).toMatchObject({ averagePortionCost: 0, weights: [], recipes: [] });
  });
  it('averages shares and ranks increases', () => {
    const recipes = [recipe('a', [uses('flour', 300), uses('milk', 100, 'ml')]), recipe('b', [uses('flour', 500)], { extras: [{ id: 'x', label: 'Gas', amount: 500 }] })];
    const stats = computeStats({ ingredients: [flour, milk], recipes, priceHistory: history }, 0);
    expect(stats.weights.map((w) => [w.ingredient.id, w.sharePct])).toEqual([['flour', 62.5], ['milk', 12.5]]);
    expect(stats.extrasSharePct).toBeCloseTo(25);
    expect(stats.increases.map((s) => [s.ingredient.id, s.changePct])).toEqual([['flour', 50]]);
    expect(priceSeries(flour, history).points[1]!.value).toBe(1500);
    expect(priceSeries(milk, history).points).toHaveLength(1);
  });
});

describe('backup', () => {
  const backup: Backup = {
    settings: { ...DEFAULT_SETTINGS, roundTo: 50 },
    ingredients: [ingredient('a')],
    recipes: [recipe('r', [uses('a', 5), sub('s')], { photo: 'local.jpg' }), recipe('s')],
    priceHistory: [{ ingredientId: 'a', unitCost: 1, dimension: 'mass', recordedAt: 1 }],
    photos: { r: '/9j/AAAA' },
  };
  const json = serializeBackup(backup, new Date(0));
  const tamper = (change: (raw: any) => void) => {
    const raw = JSON.parse(json);
    change(raw);
    return parseBackup(JSON.stringify(raw)).ok;
  };
  it('round-trips without device-specific photo references', () => {
    const result = parseBackup(json);
    expect(result).toEqual({ ok: true, backup: { ...backup, recipes: backup.recipes.map((r) => ({ ...r, photo: null })) } });
  });
  it.each<[string, (raw: any) => void]>([
    ['another app', (raw) => { raw.app = 'x'; }],
    ['a newer version', (raw) => { raw.version = 2; }],
    ['a negative price', (raw) => { raw.ingredients[0].price = -1; }],
    ['a text quantity', (raw) => { raw.ingredients[0].quantity = '1'; }],
    ['an unknown unit', (raw) => { raw.ingredients[0].unit = 'stone'; }],
    ['a dangling ingredient', (raw) => { raw.recipes[0].items[0].ingredientId = 'zzz'; }],
    ['a dangling recipe', (raw) => { raw.recipes[0].items[1].recipeId = 'zzz'; }],
    ['an incompatible unit', (raw) => { raw.recipes[0].items[0].unit = 'ml'; }],
    ['a cycle', (raw) => { raw.recipes[1].items = [{ id: 'loop', type: 'recipe', recipeId: 'r', portions: 1 }]; }],
    ['repeated ids', (raw) => { raw.ingredients.push(raw.ingredients[0]); }],
    ['a photo that is not a JPEG', (raw) => { raw.photos.r = '<script>'; }],
    ['missing lists', (raw) => { delete raw.priceHistory; }],
  ])('rejects %s', (_, change) => expect(tamper(change)).toBe(false));
  it('rejects anything that is not JSON', () => expect(parseBackup('hola').ok).toBe(false));
});
