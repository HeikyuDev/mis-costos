import { MAX_NESTING, type Backup } from '@/domain/backup';
import { createsCycle, inUseMessage, nestingThrough, pointFor, quoteNames, unitCost } from '@/domain/costing';
import type { IngredientInput, RecipeInput } from '@/domain/drafts';
import { readSettings } from '@/domain/settings';
import type {
  ExtraCost, Ingredient, IngredientKind, Library, PricePoint, Recipe, RecipeItem, Settings,
} from '@/domain/types';
import { dimensionOf, isUnitId, type Dimension, type UnitId } from '@/domain/units';
import type { Database, SqlConnection } from './database';

interface IngredientRow {
  id: string; name: string; kind: IngredientKind; price: number; quantity: number; unit: UnitId; waste_pct: number;
  note: string; created_at: number; updated_at: number;
}
interface RecipeRow {
  id: string; name: string; category: string; photo: string | null; portions: number; profit_pct: number;
  preparation: string; favorite: number; created_at: number; updated_at: number;
}
interface ItemRow {
  id: string; recipe_id: string; ingredient_id: string | null; sub_recipe_id: string | null; quantity: number;
  unit: UnitId | null;
}

/** A rule the user can act on; the message is ready to be shown. */
export class RuleError extends Error {}

function toIngredient(row: IngredientRow): Ingredient {
  return {
    id: row.id, name: row.name, kind: row.kind, price: row.price, quantity: row.quantity, unit: row.unit,
    wastePct: row.waste_pct, note: row.note, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

function groupBy<T extends { recipe_id: string }>(rows: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.recipe_id);
    if (group) group.push(row);
    else groups.set(row.recipe_id, [row]);
  }
  return groups;
}

async function readRecipes(tx: SqlConnection): Promise<Recipe[]> {
  const rows = await tx.getAllAsync<RecipeRow>('SELECT * FROM recipes', []);
  const items = groupBy(await tx.getAllAsync<ItemRow>('SELECT * FROM recipe_items ORDER BY position', []));
  const extras = groupBy(
    await tx.getAllAsync<ExtraCost & { recipe_id: string }>('SELECT * FROM recipe_extras ORDER BY position', []),
  );
  return rows.map((row) => ({
    id: row.id, name: row.name, category: row.category, photo: row.photo, portions: row.portions,
    profitPct: row.profit_pct, preparation: row.preparation, favorite: row.favorite === 1,
    createdAt: row.created_at, updatedAt: row.updated_at,
    items: (items.get(row.id) ?? []).map((item): RecipeItem =>
      item.sub_recipe_id
        ? { id: item.id, type: 'recipe', recipeId: item.sub_recipe_id, portions: item.quantity }
        : { id: item.id, type: 'ingredient', ingredientId: item.ingredient_id!, quantity: item.quantity, unit: item.unit! },
    ),
    extras: (extras.get(row.id) ?? []).map(({ id, label, amount }) => ({ id, label, amount })),
  }));
}

async function insertIngredient(tx: SqlConnection, entry: Ingredient) {
  await tx.runAsync(
    `INSERT INTO ingredients (id, name, kind, price, quantity, unit, waste_pct, note, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, kind = excluded.kind, price = excluded.price,
       quantity = excluded.quantity, unit = excluded.unit, waste_pct = excluded.waste_pct, note = excluded.note,
       updated_at = excluded.updated_at`,
    [entry.id, entry.name, entry.kind, entry.price, entry.quantity, entry.unit, entry.wastePct, entry.note,
      entry.createdAt, entry.updatedAt],
  );
}

async function insertPoint(tx: SqlConnection, point: PricePoint) {
  await tx.runAsync(
    'INSERT INTO price_points (ingredient_id, unit_cost, dimension, recorded_at) VALUES (?, ?, ?, ?)',
    [point.ingredientId, point.unitCost, point.dimension, point.recordedAt],
  );
}

async function insertRecipeHeader(tx: SqlConnection, recipe: Recipe) {
  await tx.runAsync(
    `INSERT INTO recipes (id, name, category, photo, portions, profit_pct, preparation, favorite, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, category = excluded.category, photo = excluded.photo,
       portions = excluded.portions, profit_pct = excluded.profit_pct, preparation = excluded.preparation,
       favorite = excluded.favorite, updated_at = excluded.updated_at`,
    [recipe.id, recipe.name, recipe.category, recipe.photo, recipe.portions, recipe.profitPct, recipe.preparation,
      recipe.favorite ? 1 : 0, recipe.createdAt, recipe.updatedAt],
  );
}

async function insertRecipeParts(tx: SqlConnection, recipe: Recipe) {
  for (const [position, item] of recipe.items.entries()) {
    const isIngredient = item.type === 'ingredient';
    await tx.runAsync(
      `INSERT INTO recipe_items (id, recipe_id, position, ingredient_id, sub_recipe_id, quantity, unit)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [item.id, recipe.id, position, isIngredient ? item.ingredientId : null, isIngredient ? null : item.recipeId,
        isIngredient ? item.quantity : item.portions, isIngredient ? item.unit : null],
    );
  }
  for (const [position, extra] of recipe.extras.entries()) {
    await tx.runAsync('INSERT INTO recipe_extras (id, recipe_id, position, label, amount) VALUES (?, ?, ?, ?, ?)', [
      extra.id, recipe.id, position, extra.label, extra.amount,
    ]);
  }
}

async function writeSettings(tx: SqlConnection, settings: Settings) {
  for (const [key, value] of Object.entries(settings)) {
    await tx.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, JSON.stringify(value)]);
  }
}

export class Repository {
  constructor(
    private readonly db: Database,
    private readonly newId: () => string,
    private readonly now: () => number = Date.now,
  ) {}

  load(): Promise<{ library: Library; settings: Settings }> {
    return this.db.transaction(async (tx) => {
      const ingredients = (await tx.getAllAsync<IngredientRow>('SELECT * FROM ingredients', [])).map(toIngredient);
      const points = await tx.getAllAsync<{
        ingredient_id: string; unit_cost: number; dimension: Dimension; recorded_at: number;
      }>('SELECT * FROM price_points ORDER BY id', []);
      const stored = await tx.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings', []);
      return {
        library: {
          ingredients,
          recipes: await readRecipes(tx),
          priceHistory: points.map((row) => ({
            ingredientId: row.ingredient_id, unitCost: row.unit_cost, dimension: row.dimension, recordedAt: row.recorded_at,
          })),
        },
        settings: readSettings(stored),
      };
    });
  }

  saveSettings(settings: Settings): Promise<void> {
    return this.db.transaction((tx) => writeSettings(tx, settings));
  }

  saveIngredient(input: IngredientInput, id?: string): Promise<string> {
    return this.db.transaction(async (tx) => {
      const [row] = id ? await tx.getAllAsync<IngredientRow>('SELECT * FROM ingredients WHERE id = ?', [id]) : [];
      const previous = row && toIngredient(row);
      if (previous && dimensionOf(previous.unit) !== dimensionOf(input.unit)) {
        const names = await this.recipeNamesUsing(tx, 'ingredient_id', previous.id);
        if (names.length) {
          throw new RuleError(`No se puede cambiar el tipo de unidad porque se usa en ${quoteNames(names)}.`);
        }
      }
      const at = this.now();
      const entry: Ingredient = {
        ...input, id: previous?.id ?? this.newId(), createdAt: previous?.createdAt ?? at, updatedAt: at,
      };
      await insertIngredient(tx, entry);
      const cost = unitCost(entry);
      const sameDimension = previous && dimensionOf(previous.unit) === dimensionOf(entry.unit);
      const unchanged = sameDimension && Math.abs(unitCost(previous) - cost) <= Math.abs(cost) * 1e-9;
      if (!unchanged) await insertPoint(tx, pointFor(entry, at));
      return entry.id;
    });
  }

  deleteIngredient(id: string): Promise<void> {
    return this.db.transaction(async (tx) => {
      const names = await this.recipeNamesUsing(tx, 'ingredient_id', id);
      if (names.length) throw new RuleError(inUseMessage('ingredient', names));
      await tx.runAsync('DELETE FROM ingredients WHERE id = ?', [id]);
    });
  }

  saveRecipe(input: RecipeInput, id?: string): Promise<string> {
    return this.db.transaction(async (tx) => {
      const recipes = await readRecipes(tx);
      const previous = recipes.find((entry) => entry.id === id);
      const at = this.now();
      const recipe: Recipe = {
        ...input, id: previous?.id ?? this.newId(), createdAt: previous?.createdAt ?? at, updatedAt: at,
      };
      if (recipe.items.some((item) => item.type === 'recipe' && createsCycle(recipes, recipe.id, item.recipeId))) {
        throw new RuleError('Una receta no puede contenerse a sí misma.');
      }
      // Deeper chains would make the app refuse its own backup.
      if (nestingThrough([...recipes.filter((entry) => entry.id !== recipe.id), recipe], recipe.id) > MAX_NESTING) {
        throw new RuleError(`No se puede guardar: habría más de ${MAX_NESTING} niveles de recetas dentro de recetas.`);
      }
      await insertRecipeHeader(tx, recipe);
      await tx.runAsync('DELETE FROM recipe_items WHERE recipe_id = ?', [recipe.id]);
      await tx.runAsync('DELETE FROM recipe_extras WHERE recipe_id = ?', [recipe.id]);
      await insertRecipeParts(tx, recipe);
      return recipe.id;
    });
  }

  setFavorite(id: string, favorite: boolean): Promise<void> {
    return this.db.transaction(async (tx) => {
      await tx.runAsync('UPDATE recipes SET favorite = ? WHERE id = ?', [favorite ? 1 : 0, id]);
    });
  }

  deleteRecipe(id: string): Promise<void> {
    return this.db.transaction(async (tx) => {
      const names = await this.recipeNamesUsing(tx, 'sub_recipe_id', id);
      if (names.length) throw new RuleError(inUseMessage('recipe', names));
      await tx.runAsync('DELETE FROM recipes WHERE id = ?', [id]);
    });
  }

  /** Replaces everything. Photo references must already point to stored files. */
  replaceAll({ ingredients, recipes, priceHistory, settings }: Omit<Backup, 'photos'>): Promise<void> {
    return this.db.transaction(async (tx) => {
      for (const table of ['recipe_items', 'recipe_extras', 'recipes', 'price_points', 'ingredients', 'settings']) {
        await tx.runAsync(`DELETE FROM ${table}`, []);
      }
      await writeSettings(tx, settings);
      for (const entry of ingredients) {
        if (!isUnitId(entry.unit)) throw new Error('Invalid unit');
        await insertIngredient(tx, entry);
      }
      for (const point of priceHistory) await insertPoint(tx, point);
      // Headers first: a recipe may contain another one listed after it.
      for (const recipe of recipes) await insertRecipeHeader(tx, recipe);
      for (const recipe of recipes) await insertRecipeParts(tx, recipe);
    });
  }

  private async recipeNamesUsing(tx: SqlConnection, column: 'ingredient_id' | 'sub_recipe_id', id: string) {
    const rows = await tx.getAllAsync<{ name: string }>(
      `SELECT DISTINCT recipes.name FROM recipe_items JOIN recipes ON recipes.id = recipe_items.recipe_id
       WHERE recipe_items.${column} = ? ORDER BY recipes.name`,
      [id],
    );
    return rows.map((row) => row.name);
  }
}
