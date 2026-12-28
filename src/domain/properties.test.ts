/** Checks over many generated cases. The seed is fixed, so a failure can be repeated. */
import { describe, expect, it } from 'vitest';
import { createCostBook, createsCycle, priceRecipe, unitCost, type CostableRecipe } from './costing';
import { editNumber, formatMoney, formatNumber, normalizeNumber, parseNumber, roundTo, toNumberInput } from './numbers';
import type { Ingredient, RecipeItem } from './types';
import { UNITS, toBase, unitsLike } from './units';

function random(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (max: number) => Math.floor(next() * max);
  const pick = <T,>(list: readonly T[]): T => list[int(list.length)]!;
  /** Values as typed in the app: up to 12 digits and 6 decimals, with the extremes included. */
  const amount = (min = 0) => {
    const value = pick([
      () => 0, () => 1, () => 0.000001, () => 999_999_999_999, () => int(1000), () => int(1_000_000) / 100, () => next(),
    ])();
    return Math.max(min, Number(value.toFixed(6)));
  };
  return { next, int, pick, amount };
}
const digitsOf = (text: string) => text.replace(/\D/g, '').replace(/^0+/, '');
/** The digits an edit should leave: those on screen, except that deleting a grouping dot takes the digit before it. */
function expectedDigits(shown: string, next: string) {
  const dot = [...shown].findIndex((char, at) => char === '.' && shown.slice(0, at) + shown.slice(at + 1) === next);
  return digitsOf(dot < 0 ? next : shown.slice(0, dot - 1) + shown.slice(dot));
}
const isSubsequence = (part: string, whole: string) => {
  let at = 0;
  for (const char of whole) if (char === part[at]) at++;
  return at === part.length;
};
/** Relative comparison: absolute decimals mean nothing at both 1e-6 and 1e12. */
const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1e-6, Math.abs(a), Math.abs(b));

describe('number editing', () => {
  it('keeps every digit through random typing, deleting and pasting', () => {
    const { int, pick, amount } = random(1);
    for (let round = 0; round < 400; round++) {
      let shown = '';
      for (let step = 0; step < 25; step++) {
        const at = int(shown.length + 1);
        const to = Math.min(shown.length, at + int(4));
        const key = pick(['0', '1', '5', '9', '7', ',', '.', '', '', toNumberInput(amount()), 'a', '-']);
        const next = shown.slice(0, at) + key + shown.slice(key.length > 1 ? to : key ? at : Math.min(shown.length, at + 1));
        const result = editNumber(shown, next);
        expect(result, `${shown} => ${next}`).toMatch(/^(\d{1,3}(\.\d{3})*(,\d{0,6})?)?$/);
        const [integer = '', decimals = ''] = result.replace(/\./g, '').split(',');
        // Only the size limits of a field may drop digits.
        if (integer.length === 12 || decimals.length === 6) {
          expect(isSubsequence(digitsOf(result), expectedDigits(shown, next)), `${shown} => ${next}`).toBe(true);
        } else expect(digitsOf(result), `${shown} => ${next}`).toBe(expectedDigits(shown, next));
        // Showing the result again changes nothing.
        expect(editNumber(result, result)).toBe(result);
        const value = parseNumber(result);
        if (result) expect(value, result).not.toBeNull();
        expect(parseNumber(normalizeNumber(result))).toBe(value);
        shown = result;
      }
    }
  });
  it('types any stored value back key by key', () => {
    const { amount } = random(2);
    for (let index = 0; index < 500; index++) {
      const value = amount();
      const keys = toNumberInput(value).replace(/\./g, '');
      expect(parseNumber([...keys].reduce((text, key) => editNumber(text, text + key), ''))).toBe(value);
    }
  });
  it('formats any amount without exponents or lost sign', () => {
    const read = (text: string) => Number(text.replace(/[^\d,-]/g, '').replace(',', '.'));
    const cases: [number, number][] = [
      [0, 0], [1e-9, 0], [0.005, 0.01], [1e12, 1e12], [1e15, 1e15], [1e20, 1e20], [1e21, 1e21], [1.5e24, 1.5e24], [1e30, 1e30],
    ];
    for (const [value, shownAs] of cases) {
      for (const signed of [value, -value]) {
        // Rounding to zero leaves no sign.
        const expected = signed < 0 && shownAs ? -shownAs : shownAs;
        expect(read(formatNumber(signed))).toBe(expected);
        expect(read(formatMoney(signed, { symbol: '$', decimals: 2 }))).toBe(expected);
        expect(roundTo(signed, 2)).toBe(expected);
        expect(formatNumber(signed)).toMatch(/^-?\d{1,3}(\.\d{3})*(,\d+)?$/);
        expect(formatMoney(signed, { symbol: '$', decimals: 2 })).toMatch(/^-?\$\u00A0\d{1,3}(\.\d{3})*,\d{2}$/);
      }
    }
  });
});

describe('units and waste', () => {
  const base: Pick<Ingredient, 'price' | 'quantity' | 'unit' | 'wastePct'> = { price: 100, quantity: 1, unit: 'g', wastePct: 0 };
  it('gives the same cost whatever equivalent unit is used', () => {
    const { amount } = random(3);
    for (const bought of UNITS) {
      for (const used of unitsLike(bought.id)) {
        const quantity = amount(0.000001);
        const cost = toBase((quantity * bought.factor) / used.factor, used.id) * unitCost({ ...base, quantity, unit: bought.id });
        expect(near(cost, base.price), `${quantity} ${bought.id} in ${used.id}`).toBe(true);
      }
    }
  });
  it('never lowers the cost, and spreads the full price over what is usable', () => {
    const { next, amount } = random(4);
    for (let index = 0; index < 500; index++) {
      const [price, quantity, wastePct] = [amount(), amount(0.000001), next() * 99.99];
      const clean = unitCost({ price, quantity, unit: 'kg', wastePct: 0 });
      const wasted = unitCost({ price, quantity, unit: 'kg', wastePct });
      expect(wasted).toBeGreaterThanOrEqual(clean);
      expect(near(wasted * quantity * 1000 * (1 - wastePct / 100), price)).toBe(true);
    }
  });
});

describe('pricing', () => {
  it('keeps every figure consistent', () => {
    const { amount, pick, int } = random(5);
    for (let index = 0; index < 3000; index++) {
      const [cost, markup, portions] = [amount(), pick([0, 30, 100, 165, 0.5, 100_000, int(500)]), pick([0.000001, 0.5, 1, 7, 80, 12_345])];
      const step = pick([0, 0, 0.05, 1, 10, 50, 1000]);
      const result = priceRecipe(cost, markup, portions, step);
      const label = JSON.stringify({ cost, markup, portions, step });
      for (const value of Object.values(result)) expect(Number.isFinite(value), label).toBe(true);
      expect(near(result.total, result.portionPrice * portions), label).toBe(true);
      expect(Math.abs(result.profit - (result.total - result.cost)), label).toBeLessThanOrEqual(1e-9 * Math.max(1, result.total));
      const exact = (cost * (1 + markup / 100)) / portions;
      if (!step) expect(near(result.portionPrice, exact), label).toBe(true);
      else {
        expect(result.portionPrice, label).toBeGreaterThanOrEqual(exact * (1 - 1e-8));
        expect(result.portionPrice - exact, label).toBeLessThanOrEqual(step + exact * 1e-8);
      }
    }
  });
  it('stays finite with incomplete forms', () => {
    for (const portions of [0, -1, NaN]) {
      for (const cost of [0, 100]) {
        for (const value of Object.values(priceRecipe(cost, 50, portions, 10))) expect(Number.isFinite(value)).toBe(true);
      }
    }
  });
});

describe('recipes inside recipes', () => {
  const { int, amount, pick } = random(6);
  const ingredients = Array.from({ length: 6 }, (_, index): Ingredient => ({
    id: `i${index}`, name: '', kind: 'ingredient', price: 1 + int(5000), quantity: 1 + int(5), unit: pick(['g', 'kg'] as const),
    wastePct: int(60), note: '', createdAt: 0, updatedAt: 0,
  }));
  /** Each recipe may use only earlier ones, unless `cyclic`. */
  function library(size: number, cyclic: boolean): CostableRecipe[] {
    return Array.from({ length: size }, (_, index) => ({
      id: `r${index}`,
      portions: 1 + int(12),
      extras: int(2) ? [{ id: `x${index}`, label: 'x', amount: int(500) }] : [],
      items: Array.from({ length: int(4) }, (_unused, at): RecipeItem => {
        const id = `${index}-${at}`;
        return int(2) && (cyclic || index)
          ? { id, type: 'recipe', recipeId: `r${int(cyclic ? size : index)}`, portions: 1 + int(3) }
          : { id, type: 'ingredient', ingredientId: `i${int(6)}`, quantity: 1 + int(900), unit: 'g' };
      }),
    }));
  }
  const extrasOf = (recipe: CostableRecipe, byId: Map<string, CostableRecipe>): number =>
    recipe.extras.reduce((sum, extra) => sum + extra.amount, 0) + recipe.items.reduce((sum, item) => {
      const child = item.type === 'recipe' && byId.get(item.recipeId);
      return child ? sum + (extrasOf(child, byId) / child.portions) * item.portions : sum;
    }, 0);

  it('adds up to the ingredients and extras at the bottom', () => {
    for (let round = 0; round < 150; round++) {
      const recipes = library(8, false);
      const byId = new Map(recipes.map((entry) => [entry.id, entry]));
      const book = createCostBook(ingredients, recipes);
      for (const recipe of recipes) {
        const cost = book.recipe(recipe);
        const bottom = [...book.ingredientShares(recipe).values()].reduce((sum, value) => sum + value, 0);
        expect(cost.hasProblems).toBe(false);
        expect(near(cost.total, bottom + extrasOf(recipe, byId))).toBe(true);
      }
    }
  });
  it('scales linearly', () => {
    for (let round = 0; round < 100; round++) {
      const recipes = library(6, false);
      const recipe = recipes.at(-1)!;
      const factor = 1 + amount() / 1e6;
      const scaled: CostableRecipe = {
        ...recipe,
        items: recipe.items.map((item) => (item.type === 'ingredient' ? { ...item, quantity: item.quantity * factor } : { ...item, portions: item.portions * factor })),
        extras: recipe.extras.map((extra) => ({ ...extra, amount: extra.amount * factor })),
      };
      const book = createCostBook(ingredients, recipes);
      expect(near(book.recipe(scaled).total, book.recipe(recipe).total * factor)).toBe(true);
    }
  });
  it('agrees with plain reachability when looking for cycles, and never hangs on one', () => {
    for (let round = 0; round < 150; round++) {
      const recipes = library(6, true);
      const reach = recipes.map((recipe) => recipes.map((other) => recipe.items.some((item) => item.type === 'recipe' && item.recipeId === other.id)));
      for (let k = 0; k < 6; k++) for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) reach[i]![j] ||= reach[i]![k]! && reach[k]![j]!;
      const book = createCostBook(ingredients, recipes);
      recipes.forEach((parent, i) => {
        expect(Number.isFinite(book.recipe(parent).total)).toBe(true);
        for (const value of book.ingredientShares(parent).values()) expect(Number.isFinite(value)).toBe(true);
        recipes.forEach((child, j) => expect(createsCycle(recipes, parent.id, child.id)).toBe(i === j || reach[j]![i]!));
      });
    }
  });
  it('is fast when each level uses the previous one twice', () => {
    const recipes: CostableRecipe[] = [{ id: 'r0', portions: 1, extras: [], items: [{ id: 'a', type: 'ingredient', ingredientId: 'i0', quantity: 1, unit: 'g' }] }];
    for (let level = 1; level <= 60; level++) {
      const use = (id: string): RecipeItem => ({ id: `${level}${id}`, type: 'recipe', recipeId: `r${level - 1}`, portions: 1 });
      recipes.push({ id: `r${level}`, portions: 2, extras: [], items: [use('a'), use('b')] });
    }
    const book = createCostBook(ingredients, recipes);
    // Two halves of the level below at every step, except the first, which has one portion.
    const total = book.recipe(recipes[0]!).total * 2;
    expect(near(book.recipe(recipes.at(-1)!).total, total)).toBe(true);
    expect(near(book.ingredientShares(recipes.at(-1)!).get('i0')!, total)).toBe(true);
    // The same, with a missing ingredient at the bottom.
    const broken = createCostBook([], recipes);
    expect(broken.recipe(recipes.at(-1)!)).toMatchObject({ total: 0, hasProblems: true });
  }, 5000);
});
