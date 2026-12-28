import type { Ingredient, IngredientKind, Recipe } from './types';

export function fold(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** Every word of the query must appear, in any order. */
export function matches(query: string, ...fields: string[]): boolean {
  const haystack = fold(fields.join(' '));
  return fold(query).split(/\s+/).every((word) => haystack.includes(word));
}

export function compareNames(a: string, b: string): number {
  const x = fold(a);
  const y = fold(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

export type RecipeSort = 'name' | 'recent' | 'cost' | 'price';
export interface RecipeFilter {
  query: string;
  category: string | null;
  favoritesOnly: boolean;
  sort: RecipeSort;
}

export interface PricedRecipe {
  recipe: Recipe;
  portionCost: number;
  portionPrice: number;
}

export function filterRecipes<T extends PricedRecipe>(entries: readonly T[], filter: RecipeFilter): T[] {
  const order: Record<RecipeSort, (a: T, b: T) => number> = {
    name: () => 0,
    recent: (a, b) => b.recipe.updatedAt - a.recipe.updatedAt,
    cost: (a, b) => b.portionCost - a.portionCost,
    price: (a, b) => b.portionPrice - a.portionPrice,
  };
  return entries
    .filter(
      ({ recipe }) =>
        (!filter.favoritesOnly || recipe.favorite) &&
        (filter.category === null || fold(recipe.category) === fold(filter.category)) &&
        matches(filter.query, recipe.name, recipe.category),
    )
    .sort((a, b) => order[filter.sort](a, b) || compareNames(a.recipe.name, b.recipe.name));
}

export type IngredientSort = 'name' | 'recent' | 'price';
export interface IngredientFilter {
  query: string;
  kind: IngredientKind | null;
  sort: IngredientSort;
}

export function filterIngredients(entries: readonly Ingredient[], filter: IngredientFilter): Ingredient[] {
  const order: Record<IngredientSort, (a: Ingredient, b: Ingredient) => number> = {
    name: () => 0,
    recent: (a, b) => b.updatedAt - a.updatedAt,
    price: (a, b) => b.price - a.price,
  };
  return entries
    .filter((entry) => (!filter.kind || entry.kind === filter.kind) && matches(filter.query, entry.name, entry.note))
    .sort((a, b) => order[filter.sort](a, b) || compareNames(a.name, b.name));
}

/** Distinct categories, first spelling wins, sorted by name. */
export function categoriesOf(recipes: readonly Recipe[]): string[] {
  const seen = new Map<string, string>();
  for (const { category } of recipes) {
    const key = fold(category);
    if (key && !seen.has(key)) seen.set(key, category.trim());
  }
  return [...seen.values()].sort(compareNames);
}
