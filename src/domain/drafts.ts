/** Form state: numbers stay as typed text until the form is saved. */
import { parseNumber, toNumberInput } from './numbers';
import { areCompatible, type UnitId } from './units';
import type { Ingredient, IngredientKind, Recipe } from './types';

export const LIMITS = { name: 80, note: 200, preparation: 10_000, profitPct: 100_000 } as const;

export interface IngredientDraft {
  name: string;
  kind: IngredientKind;
  price: string;
  quantity: string;
  unit: UnitId;
  wastePct: string;
  note: string;
}

export type IngredientInput = Omit<Ingredient, 'id' | 'createdAt' | 'updatedAt'>;
export type RecipeInput = Omit<Recipe, 'id' | 'createdAt' | 'updatedAt'>;
export type Errors = Record<string, string>;
export type Validation<T> = { ok: true; value: T } | { ok: false; errors: Errors };

export function emptyIngredientDraft(name = ''): IngredientDraft {
  return { name, kind: 'ingredient', price: '', quantity: '1', unit: 'kg', wastePct: '', note: '' };
}

export function ingredientToDraft(ingredient: Ingredient): IngredientDraft {
  return {
    name: ingredient.name,
    kind: ingredient.kind,
    price: toNumberInput(ingredient.price),
    quantity: toNumberInput(ingredient.quantity),
    unit: ingredient.unit,
    wastePct: ingredient.wastePct ? toNumberInput(ingredient.wastePct) : '',
    note: ingredient.note,
  };
}

/** Empty optional fields count as zero; anything unreadable is NaN. */
function optionalNumber(text: string): number {
  return text.trim() ? (parseNumber(text) ?? NaN) : 0;
}

export function validateIngredient(draft: IngredientDraft): Validation<IngredientInput> {
  const errors: Errors = {};
  const name = draft.name.trim();
  const price = parseNumber(draft.price);
  const quantity = parseNumber(draft.quantity);
  const wastePct = optionalNumber(draft.wastePct);
  if (!name) errors.name = 'Escriba un nombre.';
  if (price === null) errors.price = 'Escriba el precio de compra.';
  if (quantity === null || quantity <= 0) errors.quantity = 'Debe ser mayor que 0.';
  if (!(wastePct >= 0 && wastePct < 100)) errors.wastePct = 'Debe estar entre 0 y 99.';
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name, kind: draft.kind, price: price!, quantity: quantity!, unit: draft.unit, wastePct, note: draft.note.trim(),
    },
  };
}

export type ItemDraft =
  | { id: string; type: 'ingredient'; ingredientId: string; quantity: string; unit: UnitId }
  | { id: string; type: 'recipe'; recipeId: string; portions: string };

export interface RecipeDraft {
  name: string;
  category: string;
  photo: string | null;
  portions: string;
  profitPct: string;
  preparation: string;
  favorite: boolean;
  items: ItemDraft[];
  extras: { id: string; label: string; amount: string }[];
}

export function emptyRecipeDraft(): RecipeDraft {
  return {
    name: '', category: '', photo: null, portions: '1', profitPct: '', preparation: '', favorite: false,
    items: [], extras: [],
  };
}

export function recipeToDraft(recipe: Recipe): RecipeDraft {
  return {
    name: recipe.name,
    category: recipe.category,
    photo: recipe.photo,
    portions: toNumberInput(recipe.portions),
    profitPct: recipe.profitPct ? toNumberInput(recipe.profitPct) : '',
    preparation: recipe.preparation,
    favorite: recipe.favorite,
    items: recipe.items.map((item) =>
      item.type === 'ingredient'
        ? { ...item, quantity: toNumberInput(item.quantity) }
        : { ...item, portions: toNumberInput(item.portions) },
    ),
    extras: recipe.extras.map((extra) => ({ ...extra, amount: toNumberInput(extra.amount) })),
  };
}

/** Best-effort numbers for the live totals while the form is incomplete. */
export function draftToCostable(id: string, draft: RecipeDraft) {
  return {
    id,
    portions: parseNumber(draft.portions) ?? 0,
    profitPct: parseNumber(draft.profitPct) ?? 0,
    items: draft.items.map((item) =>
      item.type === 'ingredient'
        ? { ...item, quantity: parseNumber(item.quantity) ?? 0 }
        : { ...item, portions: parseNumber(item.portions) ?? 0 },
    ),
    extras: draft.extras.map((extra) => ({ ...extra, amount: parseNumber(extra.amount) ?? 0 })),
  };
}

/** Error keys: field names, `item:<id>` and `extra:<id>`. */
export function validateRecipe(draft: RecipeDraft, ingredients: readonly Ingredient[]): Validation<RecipeInput> {
  const errors: Errors = {};
  const unitOf = new Map(ingredients.map((entry) => [entry.id, entry.unit]));
  const name = draft.name.trim();
  const portions = parseNumber(draft.portions);
  const profitPct = optionalNumber(draft.profitPct);
  if (!name) errors.name = 'Escriba un nombre.';
  if (portions === null || portions <= 0) errors.portions = 'Debe ser mayor que 0.';
  if (!(profitPct >= 0 && profitPct <= LIMITS.profitPct)) errors.profitPct = 'Revise el porcentaje.';

  const costable = draftToCostable('', draft);
  for (const item of costable.items) {
    const amount = item.type === 'ingredient' ? item.quantity : item.portions;
    if (amount <= 0) errors[`item:${item.id}`] = 'Indique una cantidad mayor que 0.';
    if (item.type === 'ingredient') {
      const purchaseUnit = unitOf.get(item.ingredientId);
      if (!purchaseUnit) errors[`item:${item.id}`] = 'Este ingrediente ya no existe.';
      else if (!areCompatible(item.unit, purchaseUnit)) {
        errors[`item:${item.id}`] = 'La unidad no coincide con la de compra.';
      }
    }
  }
  for (const extra of draft.extras) {
    if (!extra.label.trim()) errors[`extra:${extra.id}`] = 'Escriba un concepto.';
    else if (parseNumber(extra.amount) === null) errors[`extra:${extra.id}`] = 'Escriba un importe.';
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name,
      category: draft.category.trim(),
      photo: draft.photo,
      portions: portions!,
      profitPct,
      preparation: draft.preparation.trim(),
      favorite: draft.favorite,
      items: costable.items,
      extras: costable.extras.map((extra) => ({ ...extra, label: extra.label.trim() })),
    },
  };
}
