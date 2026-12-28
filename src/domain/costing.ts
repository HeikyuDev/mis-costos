import { areCompatible, dimensionOf, toBase } from './units';
import type { Ingredient, PricePoint, Recipe, RecipeItem } from './types';

/** Cost of one usable base unit (g, ml, unit), waste included. */
export function unitCost(ingredient: Pick<Ingredient, 'price' | 'quantity' | 'unit' | 'wastePct'>): number {
  const usable = toBase(ingredient.quantity, ingredient.unit) * (1 - ingredient.wastePct / 100);
  return usable > 0 ? ingredient.price / usable : 0;
}

export function pointFor(ingredient: Ingredient, recordedAt: number): PricePoint {
  return { ingredientId: ingredient.id, unitCost: unitCost(ingredient), dimension: dimensionOf(ingredient.unit), recordedAt };
}

export type ItemProblem = 'missing' | 'incompatible' | 'cycle';

export interface ItemCost {
  item: RecipeItem;
  cost: number;
  problem?: ItemProblem;
}

export interface RecipeCost {
  items: ItemCost[];
  itemsCost: number;
  extrasCost: number;
  total: number;
  hasProblems: boolean;
}

export type CostableRecipe = Pick<Recipe, 'id' | 'portions' | 'items' | 'extras'>;

export interface CostBook {
  recipe(recipe: CostableRecipe): RecipeCost;
  /** Cost that each ingredient contributes, looking through sub-recipes. */
  ingredientShares(recipe: CostableRecipe): Map<string, number>;
}

export function createCostBook(ingredients: readonly Ingredient[], recipes: readonly CostableRecipe[]): CostBook {
  const ingredientById = new Map(ingredients.map((entry) => [entry.id, entry]));
  const recipeById = new Map(recipes.map((entry) => [entry.id, entry]));
  const cache = new Map<CostableRecipe, RecipeCost>();
  const cyclic = new WeakSet<RecipeCost>();
  const shareCache = new Map<CostableRecipe, Map<string, number>>();

  function compute(recipe: CostableRecipe, path: ReadonlySet<string>): RecipeCost {
    const cached = cache.get(recipe);
    if (cached) return cached;
    const inner = new Set(path).add(recipe.id);
    let nestedProblem = false;
    let nestedCycle = false;
    const items = recipe.items.map((item): ItemCost => {
      if (item.type === 'ingredient') {
        const ingredient = ingredientById.get(item.ingredientId);
        if (!ingredient) return { item, cost: 0, problem: 'missing' };
        if (!areCompatible(item.unit, ingredient.unit)) return { item, cost: 0, problem: 'incompatible' };
        return { item, cost: toBase(item.quantity, item.unit) * unitCost(ingredient) };
      }
      const child = recipeById.get(item.recipeId);
      if (!child) return { item, cost: 0, problem: 'missing' };
      if (inner.has(child.id)) return { item, cost: 0, problem: 'cycle' };
      const childCost = compute(child, inner);
      nestedProblem ||= childCost.hasProblems;
      nestedCycle ||= cyclic.has(childCost);
      const cost = child.portions > 0 ? (childCost.total / child.portions) * item.portions : 0;
      return { item, cost };
    });
    const itemsCost = items.reduce((sum, entry) => sum + entry.cost, 0);
    const extrasCost = recipe.extras.reduce((sum, extra) => sum + extra.amount, 0);
    const result: RecipeCost = {
      items,
      itemsCost,
      extrasCost,
      total: itemsCost + extrasCost,
      hasProblems: nestedProblem || items.some((entry) => entry.problem),
    };
    // A cycle makes the result depend on the entry point, so do not reuse it.
    if (nestedCycle || items.some((entry) => entry.problem === 'cycle')) cyclic.add(result);
    else cache.set(recipe, result);
    return result;
  }

  function sharesOf(recipe: CostableRecipe, path: ReadonlySet<string>): Map<string, number> {
    const cached = shareCache.get(recipe);
    if (cached) return cached;
    const inner = new Set(path).add(recipe.id);
    const shares = new Map<string, number>();
    const add = (id: string, cost: number) => shares.set(id, (shares.get(id) ?? 0) + cost);
    const cost = compute(recipe, path);
    for (const { item, cost: amount } of cost.items) {
      if (item.type === 'ingredient') {
        add(item.ingredientId, amount);
        continue;
      }
      const child = recipeById.get(item.recipeId);
      if (!child || inner.has(child.id) || child.portions <= 0) continue;
      for (const [id, part] of sharesOf(child, inner)) add(id, (part / child.portions) * item.portions);
    }
    if (!cyclic.has(cost)) shareCache.set(recipe, shares);
    return shares;
  }

  return {
    recipe: (recipe) => compute(recipe, new Set()),
    ingredientShares: (recipe) => new Map(sharesOf(recipe, new Set())),
  };
}

/** True when using `childId` inside `parentId` would make a recipe contain itself. */
export function createsCycle(
  recipes: readonly Pick<Recipe, 'id' | 'items'>[],
  parentId: string,
  childId: string,
): boolean {
  const byId = new Map(recipes.map((entry) => [entry.id, entry]));
  const pending = [childId];
  const seen = new Set<string>();
  while (pending.length) {
    const id = pending.pop()!;
    if (id === parentId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const item of byId.get(id)?.items ?? []) if (item.type === 'recipe') pending.push(item.recipeId);
  }
  return false;
}

/** Levels in the longest chain of recipes passing through `id`. The recipes must be free of cycles. */
export function nestingThrough(recipes: readonly Pick<Recipe, 'id' | 'items'>[], id: string): number {
  const contents = new Map<string, string[]>();
  const users = new Map<string, string[]>();
  for (const recipe of recipes) {
    for (const item of recipe.items) {
      if (item.type !== 'recipe') continue;
      for (const [links, from, to] of [[contents, recipe.id, item.recipeId], [users, item.recipeId, recipe.id]] as const) {
        const known = links.get(from);
        if (known) known.push(to);
        else links.set(from, [to]);
      }
    }
  }
  const levels = (links: Map<string, string[]>) => {
    const cache = new Map<string, number>();
    const from = (current: string): number => {
      let result = cache.get(current);
      if (result === undefined) {
        result = 1;
        for (const next of links.get(current) ?? []) result = Math.max(result, 1 + from(next));
        cache.set(current, result);
      }
      return result;
    };
    return from(id);
  };
  // The recipe itself is counted on both sides.
  return levels(contents) + levels(users) - 1;
}

export interface Pricing {
  cost: number;
  profit: number;
  total: number;
  portionCost: number;
  portionPrice: number;
  /** Profit as a share of the sale price. */
  marginPct: number;
  /** Profit over cost actually obtained, after rounding. */
  markupPct: number;
}

export function priceRecipe(cost: number, profitPct: number, portions: number, roundUpTo = 0): Pricing {
  const count = portions > 0 ? portions : 1;
  let portionPrice = (cost * (1 + profitPct / 100)) / count;
  if (roundUpTo > 0) {
    // The tolerance keeps 300.00000000001 from jumping to the next multiple.
    const multiples = portionPrice / roundUpTo;
    const rounded = Math.ceil(multiples - 1e-9 * Math.max(1, multiples));
    portionPrice = (multiples > 0 ? Math.max(1, rounded) : 0) * roundUpTo;
  }
  const total = portionPrice * count;
  const profit = total - cost;
  return {
    cost,
    profit,
    total,
    portionCost: cost / count,
    portionPrice,
    marginPct: total > 0 ? (profit / total) * 100 : 0,
    markupPct: cost > 0 ? (profit / cost) * 100 : 0,
  };
}

export function recipesUsingIngredient(recipes: readonly Recipe[], ingredientId: string): Recipe[] {
  return recipes.filter((recipe) =>
    recipe.items.some((item) => item.type === 'ingredient' && item.ingredientId === ingredientId),
  );
}

export function recipesUsingRecipe(recipes: readonly Recipe[], recipeId: string): Recipe[] {
  return recipes.filter((recipe) => recipe.items.some((item) => item.type === 'recipe' && item.recipeId === recipeId));
}

export function quoteNames(names: readonly string[]): string {
  return names.map((name) => `«${name}»`).join(', ');
}

/** Explains why something cannot be deleted, naming the recipes to change first. */
export function inUseMessage(kind: 'ingredient' | 'recipe', recipeNames: readonly string[]): string {
  const [remove, erase] = kind === 'ingredient' ? ['Quítelo', 'eliminarlo'] : ['Quítela', 'eliminarla'];
  const where = recipeNames.length === 1 ? 'esa receta' : 'esas recetas';
  return `Se usa en ${quoteNames(recipeNames)}. ${remove} de ${where} antes de ${erase}.`;
}
