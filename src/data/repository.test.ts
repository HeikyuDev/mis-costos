import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import type { IngredientInput, RecipeInput } from '@/domain/drafts';
import { parseBackup, serializeBackup } from '@/domain/backup';
import { createCostBook } from '@/domain/costing';
import { DEFAULT_SETTINGS } from '@/domain/types';
import { Database, NewerDatabaseError } from './database';
import { Repository, RuleError } from './repository';
import { sampleLibrary } from './sample';
import { connect, type FailingConnection } from './test-connection';

const flour: IngredientInput = { name: 'Harina', kind: 'ingredient', price: 1000, quantity: 1, unit: 'kg', wastePct: 0, note: '' };
const bread: RecipeInput = {
  name: 'Pan', category: '', photo: null, portions: 4, profitPct: 50, preparation: '', favorite: false, items: [], extras: [],
};

describe('repository', () => {
  let connection: FailingConnection;
  let repo: Repository;
  let id: number;
  let clock: number;
  const newId = () => `id${++id}`;
  beforeEach(async () => {
    id = 0;
    clock = 0;
    connection = connect(new DatabaseSync(':memory:'));
    repo = new Repository(await Database.open(connection), newId, () => ++clock);
  });

  it('migrates once and reopens', async () => {
    await repo.saveIngredient(flour);
    const reopened = new Repository(await Database.open(connection), newId);
    expect((await reopened.load()).library.ingredients).toHaveLength(1);
  });
  it('refuses a database from a newer version', async () => {
    await connection.execAsync('PRAGMA user_version = 99');
    await expect(Database.open(connection)).rejects.toBeInstanceOf(NewerDatabaseError);
  });
  it('records a price point only when the unit cost changes', async () => {
    const key = await repo.saveIngredient(flour);
    await repo.saveIngredient({ ...flour, name: 'Harina 000' }, key);
    await repo.saveIngredient({ ...flour, price: 2000, quantity: 2000, unit: 'g' }, key);
    await repo.saveIngredient({ ...flour, price: 1500 }, key);
    const { library } = await repo.load();
    expect(library.priceHistory.map((point) => point.unitCost)).toEqual([1, 1.5]);
    expect(library.ingredients[0]).toMatchObject({ price: 1500, createdAt: 1, updatedAt: 4 });
  });
  it('records a price point when only the waste changes', async () => {
    const key = await repo.saveIngredient(flour);
    await repo.saveIngredient({ ...flour, wastePct: 50 }, key);
    expect((await repo.load()).library.priceHistory.map((point) => point.unitCost)).toEqual([1, 2]);
  });
  it('allows another kind of unit while nothing uses the ingredient', async () => {
    const key = await repo.saveIngredient(flour);
    await repo.saveIngredient({ ...flour, unit: 'l' }, key);
    const { library } = await repo.load();
    expect(library.ingredients[0]!.unit).toBe('l');
    expect(library.priceHistory.map((point) => point.dimension)).toEqual(['mass', 'volume']);
  });
  it('falls back to defaults when stored settings are damaged', async () => {
    await repo.saveSettings({ ...DEFAULT_SETTINGS, theme: 'dark' });
    for (const [key, value] of [['currencySymbol', '{oops'], ['decimals', '"two"'], ['roundTo', '-5']]) {
      await connection.runAsync('UPDATE settings SET value = ? WHERE key = ?', [value!, key!]);
    }
    expect((await repo.load()).settings).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark' });
  });
  it('stores a full recipe in order and replaces its parts', async () => {
    const key = await repo.saveIngredient(flour);
    const items = ['b', 'a'].map((itemId) => ({ id: itemId, type: 'ingredient' as const, ingredientId: key, quantity: 100, unit: 'g' as const }));
    const recipe = await repo.saveRecipe({ ...bread, items, extras: [{ id: 'x', label: 'Gas', amount: 10 }] });
    expect((await repo.load()).library.recipes[0]!.items).toEqual(items);
    await repo.saveRecipe({ ...bread, items: [items[1]!] }, recipe);
    expect((await repo.load()).library.recipes[0]).toMatchObject({ items: [items[1]], extras: [] });
  });
  it('blocks deleting or changing the dimension of something in use', async () => {
    const key = await repo.saveIngredient(flour);
    const base = await repo.saveRecipe({ ...bread, items: [{ id: 'i', type: 'ingredient', ingredientId: key, quantity: 1, unit: 'g' }] });
    const cake = await repo.saveRecipe({ ...bread, name: 'Torta', items: [{ id: 's', type: 'recipe', recipeId: base, portions: 1 }] });
    await expect(repo.deleteIngredient(key)).rejects.toThrow(/«Pan»/);
    await expect(repo.deleteRecipe(base)).rejects.toThrow(/«Torta»/);
    await expect(repo.saveIngredient({ ...flour, unit: 'l' }, key)).rejects.toThrow(RuleError);
    await repo.deleteRecipe(cake);
    await repo.deleteRecipe(base);
    await repo.deleteIngredient(key);
    expect((await repo.load()).library).toEqual({ ingredients: [], recipes: [], priceHistory: [] });
  });
  describe('recipes nested inside recipes', () => {
    const uses = (child: string, itemId: string) => ({ id: itemId, type: 'recipe' as const, recipeId: child, portions: 1 });
    /** Saves a chain, each recipe using the previous one; returns ids from the bottom up. */
    async function chain(length: number) {
      const ids = [await repo.saveRecipe(bread)];
      while (ids.length < length) ids.push(await repo.saveRecipe({ ...bread, items: [uses(ids.at(-1)!, `c${++id}`)] }));
      return ids;
    }

    it('accepts 100 levels, which can be exported and imported', async () => {
      await chain(100);
      const { library, settings } = await repo.load();
      const result = parseBackup(serializeBackup({ ...library, settings, photos: {} }, new Date(0)));
      expect(result.ok).toBe(true);
      if (result.ok) await repo.replaceAll(result.backup);
      expect((await repo.load()).library.recipes).toHaveLength(100);
    });
    it('refuses level 101 added on top', async () => {
      const ids = await chain(100);
      const saving = repo.saveRecipe({ ...bread, items: [uses(ids.at(-1)!, 'top')] });
      await expect(saving).rejects.toThrow(RuleError);
      await expect(saving).rejects.toThrow(/100 niveles/);
      expect((await repo.load()).library.recipes).toHaveLength(100);
    });
    it('counts the recipes that use the one being saved', async () => {
      const ids = await chain(100);
      const extra = await repo.saveRecipe(bread);
      await expect(repo.saveRecipe({ ...bread, items: [uses(extra, 'low')] }, ids[0])).rejects.toThrow(/100 niveles/);
      expect((await repo.load()).library.recipes.find((entry) => entry.id === ids[0])!.items).toEqual([]);
    });
    it('counts both sides when joining two chains', async () => {
      const lower = await chain(50);
      const upper = await chain(51);
      await expect(repo.saveRecipe({ ...bread, items: [uses(lower.at(-1)!, 'join')] }, upper[0])).rejects.toThrow(RuleError);
      await repo.saveRecipe({ ...bread, items: [uses(lower.at(-2)!, 'join')] }, upper[0]);
    });
  });

  it('refuses cycles', async () => {
    const a = await repo.saveRecipe(bread);
    const b = await repo.saveRecipe({ ...bread, items: [{ id: '1', type: 'recipe', recipeId: a, portions: 1 }] });
    await expect(repo.saveRecipe({ ...bread, items: [{ id: '2', type: 'recipe', recipeId: b, portions: 1 }] }, a)).rejects.toThrow(RuleError);
  });
  it('keeps settings', async () => {
    expect((await repo.load()).settings).toEqual(DEFAULT_SETTINGS);
    await repo.saveSettings({ ...DEFAULT_SETTINGS, theme: 'dark', roundTo: 50 });
    expect((await repo.load()).settings).toMatchObject({ theme: 'dark', roundTo: 50 });
  });
  it('restores a backup exactly, with sub-recipes in any order', async () => {
    const sample = sampleLibrary(newId, 1e12);
    sample.recipes.reverse();
    const parsed = parseBackup(serializeBackup({ ...sample, settings: DEFAULT_SETTINGS, photos: {} }, new Date()));
    if (!parsed.ok) throw new Error(parsed.error);
    await repo.saveIngredient(flour);
    await repo.replaceAll(parsed.backup);
    const { library } = await repo.load();
    expect(library).toEqual(sample);
    const book = createCostBook(library.ingredients, library.recipes);
    expect(library.recipes.every((recipe) => !book.recipe(recipe).hasProblems)).toBe(true);
  });
  it('leaves the data intact when a restore fails halfway', async () => {
    await repo.saveIngredient(flour);
    const before = await repo.load();
    const sample = sampleLibrary(newId, 1e12);
    sample.recipes[0]!.items.push({ id: 'bad', type: 'recipe', recipeId: 'nowhere', portions: 1 });
    await expect(repo.replaceAll({ ...sample, settings: DEFAULT_SETTINGS })).rejects.toThrow();
    expect(await repo.load()).toEqual(before);
  });
  it('creates every table from an empty database', async () => {
    const tables = await connection.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name", []);
    expect(tables.map((table) => table.name)).toEqual(['ingredients', 'price_points', 'recipe_extras', 'recipe_items', 'recipes', 'settings']);
    expect(await connection.getAllAsync('PRAGMA user_version', [])).toEqual([{ user_version: 1 }]);
    expect(await repo.load()).toEqual({ library: { ingredients: [], recipes: [], priceHistory: [] }, settings: DEFAULT_SETTINGS });
  });
  it('leaves an interrupted migration as if it had not started', async () => {
    const fresh = connect(new DatabaseSync(':memory:'));
    const exec = fresh.execAsync;
    fresh.execAsync = async (sql) => {
      if (sql.startsWith('PRAGMA user_version =')) throw new Error('killed');
      return exec(sql);
    };
    await expect(Database.open(fresh)).rejects.toThrow('killed');
    fresh.execAsync = exec;
    const second = new Repository(await Database.open(fresh), newId);
    expect((await second.load()).library.recipes).toEqual([]);
  });
  it('marks favourites without touching anything else', async () => {
    const key = await repo.saveRecipe(bread);
    const [before] = (await repo.load()).library.recipes;
    await repo.setFavorite(key, true);
    expect((await repo.load()).library.recipes[0]).toEqual({ ...before, favorite: true });
    await repo.setFavorite(key, false);
    expect((await repo.load()).library.recipes[0]).toEqual(before);
  });
  it('deletes an ingredient together with its history, and only its own', async () => {
    const [a] = [await repo.saveIngredient(flour), await repo.saveIngredient({ ...flour, name: 'Sal' })];
    await repo.deleteIngredient(a);
    const { library } = await repo.load();
    expect(library.ingredients.map((entry) => entry.name)).toEqual(['Sal']);
    expect(library.priceHistory).toHaveLength(1);
    await repo.deleteIngredient('gone');
  });
  it('keeps the previous recipe whichever statement of the save fails', async () => {
    const key = await repo.saveIngredient(flour);
    const item = (itemId: string) => ({ id: itemId, type: 'ingredient' as const, ingredientId: key, quantity: 5, unit: 'g' as const });
    const recipe = await repo.saveRecipe({ ...bread, items: [item('a'), item('b')], extras: [{ id: 'x', label: 'Gas', amount: 1 }] });
    const before = await repo.load();
    const edited = { ...bread, name: 'Otro', items: [item('c')], extras: [{ id: 'y', label: 'Luz', amount: 2 }] };
    for (let at = 1; at <= 5; at++) {
      connection.failAt = at;
      await expect(repo.saveRecipe(edited, recipe)).rejects.toThrow('disk full');
      expect(await repo.load()).toEqual(before);
    }
    await repo.saveRecipe(edited, recipe);
    expect((await repo.load()).library.recipes[0]).toMatchObject({ name: 'Otro', items: [item('c')] });
  });
  it('does not add a price point when the ingredient is not saved', async () => {
    const key = await repo.saveIngredient(flour);
    const before = await repo.load();
    connection.failAt = 2;
    await expect(repo.saveIngredient({ ...flour, price: 9 }, key)).rejects.toThrow('disk full');
    expect(await repo.load()).toEqual(before);
  });
  it('keeps working after a failed write', async () => {
    connection.failAt = 1;
    const results = await Promise.allSettled([repo.saveIngredient(flour), repo.saveIngredient({ ...flour, name: 'Sal' })]);
    expect(results.map((result) => result.status)).toEqual(['rejected', 'fulfilled']);
    expect((await repo.load()).library.ingredients.map((entry) => entry.name)).toEqual(['Sal']);
  });
  it('stores text that looks like SQL as text', async () => {
    const name = "'); DROP TABLE recipes; --";
    const key = await repo.saveIngredient({ ...flour, name });
    await repo.saveRecipe({ ...bread, name, items: [{ id: 'i', type: 'ingredient', ingredientId: key, quantity: 1, unit: 'g' }] });
    const { library } = await repo.load();
    expect([library.ingredients[0]!.name, library.recipes[0]!.name]).toEqual([name, name]);
  });
  it('serialises concurrent writes', async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => repo.saveIngredient({ ...flour, name: `n${i}` })));
    expect((await repo.load()).library.ingredients).toHaveLength(20);
  });
});
