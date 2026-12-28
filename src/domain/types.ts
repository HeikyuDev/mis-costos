import type { Dimension, UnitId } from './units';

export const INGREDIENT_KINDS = ['ingredient', 'packaging', 'other'] as const;
export type IngredientKind = (typeof INGREDIENT_KINDS)[number];

export interface Ingredient {
  id: string;
  name: string;
  kind: IngredientKind;
  /** Price paid for `quantity` of `unit`. */
  price: number;
  quantity: number;
  unit: UnitId;
  /** Share lost when peeling, trimming, etc. 0 <= wastePct < 100 */
  wastePct: number;
  note: string;
  createdAt: number;
  updatedAt: number;
}

export type RecipeItem =
  | { id: string; type: 'ingredient'; ingredientId: string; quantity: number; unit: UnitId }
  | { id: string; type: 'recipe'; recipeId: string; portions: number };

export interface ExtraCost {
  id: string;
  label: string;
  amount: number;
}

export interface Recipe {
  id: string;
  name: string;
  category: string;
  /** Opaque reference resolved by the photo storage. */
  photo: string | null;
  portions: number;
  /** Markup over cost, not margin over sale. */
  profitPct: number;
  preparation: string;
  favorite: boolean;
  items: RecipeItem[];
  extras: ExtraCost[];
  createdAt: number;
  updatedAt: number;
}

export interface PricePoint {
  ingredientId: string;
  /** Cost of one usable base unit (g, ml, unit). */
  unitCost: number;
  dimension: Dimension;
  recordedAt: number;
}

export type ThemePreference = 'system' | 'light' | 'dark';

export interface Settings {
  currencySymbol: string;
  decimals: number;
  /** Portion price is rounded up to a multiple of this; 0 disables it. */
  roundTo: number;
  theme: ThemePreference;
}

export const DEFAULT_SETTINGS: Settings = { currencySymbol: '$', decimals: 2, roundTo: 0, theme: 'system' };

export interface Library {
  ingredients: Ingredient[];
  recipes: Recipe[];
  priceHistory: PricePoint[];
}
