/** A recipe form kept on disk while the camera is open, since Android may close the app meanwhile. */
import { createsCycle } from './costing';
import type { ItemDraft, RecipeDraft } from './drafts';
import type { Library } from './types';
import { isUnitId } from './units';

export interface SavedDraft {
  recipeId: string;
  isNew: boolean;
  draft: RecipeDraft;
}

export function serializeDraft(saved: SavedDraft): string {
  return JSON.stringify(saved);
}

type Raw = Record<string, unknown>;

function hasTexts(value: unknown, keys: readonly string[]): value is Raw {
  return typeof value === 'object' && value !== null && keys.every((key) => typeof (value as Raw)[key] === 'string');
}

function isItem(value: unknown): value is ItemDraft {
  if (!hasTexts(value, ['id', 'type'])) return false;
  return value.type === 'recipe'
    ? hasTexts(value, ['recipeId', 'portions'])
    : value.type === 'ingredient' && hasTexts(value, ['ingredientId', 'quantity']) && isUnitId(value.unit);
}

function read(text: string): SavedDraft | null {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    return null;
  }
  if (!hasTexts(root, ['recipeId']) || typeof root.isNew !== 'boolean') return null;
  const { draft } = root;
  if (!hasTexts(draft, ['name', 'category', 'portions', 'profitPct', 'preparation'])) return null;
  const { photo, favorite, items, extras } = draft;
  const valid =
    (photo === null || typeof photo === 'string') && typeof favorite === 'boolean' &&
    Array.isArray(items) && items.every(isItem) &&
    Array.isArray(extras) && extras.every((extra) => hasTexts(extra, ['id', 'label', 'amount']));
  return valid ? (root as unknown as SavedDraft) : null;
}

/** Restores a draft, adapting it to what the library holds now. Null when unreadable. */
export function parseSavedDraft(text: string, { ingredients, recipes }: Library): SavedDraft | null {
  const saved = read(text);
  if (!saved) return null;
  const { recipeId, draft } = saved;
  const items = draft.items.filter((item) =>
    item.type === 'ingredient'
      ? ingredients.some((entry) => entry.id === item.ingredientId)
      : recipes.some((entry) => entry.id === item.recipeId) && !createsCycle(recipes, recipeId, item.recipeId),
  );
  // If the recipe was deleted meanwhile, the work is kept as a new one.
  return { recipeId, isNew: !recipes.some((entry) => entry.id === recipeId), draft: { ...draft, items } };
}

/** Photo that must survive the start-up clean-up. */
export function savedDraftPhoto(text: string): string | null {
  return read(text)?.draft.photo ?? null;
}
