/** State of the recipe editor, kept apart from the screen so it can be tested. */
import { createCostBook, createsCycle, priceRecipe, type Pricing, type RecipeCost } from '@/domain/costing';
import { draftToCostable, emptyRecipeDraft, recipeToDraft, type Errors, type ItemDraft, type RecipeDraft } from '@/domain/drafts';
import type { SavedDraft } from '@/domain/saved-draft';
import type { Library, Recipe } from '@/domain/types';

export interface RecipeForm {
  recipeId: string;
  isNew: boolean;
  draft: RecipeDraft;
  errors: Errors;
  dirty: boolean;
}

export function openForm(library: Library, id: string | undefined, newId: () => string, saved?: SavedDraft): RecipeForm {
  if (saved) return { ...saved, errors: {}, dirty: true };
  const recipe = library.recipes.find((entry) => entry.id === id);
  return {
    recipeId: recipe?.id ?? newId(),
    isNew: !recipe,
    draft: recipe ? recipeToDraft(recipe) : emptyRecipeDraft(),
    errors: {},
    dirty: false,
  };
}

/** Applies an edit and clears the errors it may have fixed. */
export function edit(form: RecipeForm, change: Partial<RecipeDraft>, fixed?: string): RecipeForm {
  const errors = Object.fromEntries(Object.entries(form.errors).filter(([key]) => !(key in change) && key !== fixed));
  return { ...form, draft: { ...form.draft, ...change }, errors, dirty: true };
}

type Extra = RecipeDraft['extras'][number];
const replace = <T extends { id: string }>(list: readonly T[], next: T) => list.map((entry) => (entry.id === next.id ? next : entry));
const without = <T extends { id: string }>(list: readonly T[], id: string) => list.filter((entry) => entry.id !== id);

export const addItem = (form: RecipeForm, item: ItemDraft) => edit(form, { items: [...form.draft.items, item] });
export const updateItem = (form: RecipeForm, item: ItemDraft) =>
  edit(form, { items: replace(form.draft.items, item) }, `item:${item.id}`);
export const removeItem = (form: RecipeForm, id: string) => edit(form, { items: without(form.draft.items, id) }, `item:${id}`);
export const addExtra = (form: RecipeForm, id: string) =>
  edit(form, { extras: [...form.draft.extras, { id, label: '', amount: '' }] });
export const updateExtra = (form: RecipeForm, extra: Extra) =>
  edit(form, { extras: replace(form.draft.extras, extra) }, `extra:${extra.id}`);
export const removeExtra = (form: RecipeForm, id: string) =>
  edit(form, { extras: without(form.draft.extras, id) }, `extra:${id}`);

export interface Preview {
  cost: RecipeCost;
  pricing: Pricing;
  /** False while the portions are empty or zero: there is no price per portion to show. */
  hasPortions: boolean;
}

export function preview({ recipeId, draft }: RecipeForm, { ingredients, recipes }: Library, roundTo: number): Preview {
  const costable = draftToCostable(recipeId, draft);
  // The stored version of this recipe must not shadow the one being edited.
  const cost = createCostBook(ingredients, recipes.filter((entry) => entry.id !== recipeId)).recipe(costable);
  const hasPortions = costable.portions > 0;
  // Rounding applies per portion, so without portions the plain figures are shown.
  return { cost, pricing: priceRecipe(cost.total, costable.profitPct, costable.portions, hasPortions ? roundTo : 0), hasPortions };
}

/** Recipes that can be added without making this one contain itself. */
export function availableRecipes(recipes: readonly Recipe[], recipeId: string): Recipe[] {
  return recipes.filter((entry) => entry.id !== recipeId && !createsCycle(recipes, recipeId, entry.id));
}
