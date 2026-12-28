import { createCostBook, priceRecipe } from './costing';
import { dimensionOf, referenceUnit } from './units';
import type { Ingredient, Library, PricePoint } from './types';

export interface PriceSeries {
  ingredient: Ingredient;
  /** Oldest first, expressed per kilo, litre or unit. */
  points: { value: number; recordedAt: number }[];
  changePct: number;
}

export interface CostStats {
  recipeCount: number;
  ingredientCount: number;
  averagePortionCost: number;
  averageMarginPct: number;
  /** Average share of recipe cost, 0-100, largest first. */
  weights: { ingredient: Ingredient; sharePct: number; recipeCount: number }[];
  extrasSharePct: number;
  recipes: { id: string; name: string; portionCost: number; portionPrice: number; marginPct: number }[];
  /** Ingredients whose price moved at least once, latest change first. */
  series: PriceSeries[];
  increases: PriceSeries[];
}

export function priceSeries(ingredient: Ingredient, history: readonly PricePoint[]): PriceSeries {
  // Points from another dimension (kilos vs. units) are not comparable.
  const dimension = dimensionOf(ingredient.unit);
  const factor = referenceUnit(dimension).factor;
  const points = history
    .filter((point) => point.ingredientId === ingredient.id && point.dimension === dimension)
    .sort((a, b) => a.recordedAt - b.recordedAt)
    .map((point) => ({ value: point.unitCost * factor, recordedAt: point.recordedAt }));
  const first = points[0]?.value ?? 0;
  const last = points.at(-1)?.value ?? 0;
  return { ingredient, points, changePct: first > 0 ? ((last - first) / first) * 100 : 0 };
}

export function computeStats({ ingredients, recipes, priceHistory }: Library, roundUpTo: number): CostStats {
  const book = createCostBook(ingredients, recipes);
  const costed = recipes
    .map((recipe) => {
      const cost = book.recipe(recipe).total;
      return { recipe, cost, pricing: priceRecipe(cost, recipe.profitPct, recipe.portions, roundUpTo) };
    })
    .filter((entry) => entry.cost > 0);
  const average = (values: number[]) =>
    values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

  const shares = new Map<string, { sum: number; count: number }>();
  let ingredientShare = 0;
  for (const { recipe, cost } of costed) {
    for (const [id, amount] of book.ingredientShares(recipe)) {
      const entry = shares.get(id) ?? { sum: 0, count: 0 };
      const share = amount / cost;
      shares.set(id, { sum: entry.sum + share, count: entry.count + 1 });
      ingredientShare += share;
    }
  }

  const series = ingredients
    .map((ingredient) => priceSeries(ingredient, priceHistory))
    .filter((entry) => entry.points.length > 1)
    .sort((a, b) => b.points.at(-1)!.recordedAt - a.points.at(-1)!.recordedAt);

  return {
    recipeCount: recipes.length,
    ingredientCount: ingredients.length,
    averagePortionCost: average(costed.map((entry) => entry.pricing.portionCost)),
    averageMarginPct: average(costed.map((entry) => entry.pricing.marginPct)),
    weights: ingredients
      .flatMap((ingredient) => {
        const entry = shares.get(ingredient.id);
        return entry && entry.sum > 0
          ? [{ ingredient, sharePct: (entry.sum / costed.length) * 100, recipeCount: entry.count }]
          : [];
      })
      .sort((a, b) => b.sharePct - a.sharePct),
    extrasSharePct: costed.length ? Math.max(0, (1 - ingredientShare / costed.length) * 100) : 0,
    recipes: costed
      .map(({ recipe, pricing }) => ({
        id: recipe.id,
        name: recipe.name,
        portionCost: pricing.portionCost,
        portionPrice: pricing.portionPrice,
        marginPct: pricing.marginPct,
      }))
      .sort((a, b) => b.portionCost - a.portionCost),
    series,
    increases: series.filter((entry) => entry.changePct > 0).sort((a, b) => b.changePct - a.changePct),
  };
}
