import { areSettings } from './settings';
import { INGREDIENT_KINDS, type Ingredient, type Library, type PricePoint, type Recipe, type RecipeItem, type Settings } from './types';
import { areCompatible, isUnitId } from './units';

export const BACKUP_VERSION = 1;
const APP_ID = 'com.heikyudev.miscostos';

export interface Backup extends Library {
  settings: Settings;
  /** Base64 JPEG data keyed by recipe id. */
  photos: Record<string, string>;
}

export type BackupResult = { ok: true; backup: Backup } | { ok: false; error: string };

export function serializeBackup(backup: Backup, exportedAt: Date): string {
  const { settings, ingredients, priceHistory, photos } = backup;
  // Photo references only mean something on this device.
  const recipes = backup.recipes.map((recipe) => ({ ...recipe, photo: null }));
  return JSON.stringify({
    app: APP_ID, version: BACKUP_VERSION, exportedAt: exportedAt.toISOString(),
    settings, ingredients, recipes, priceHistory, photos,
  });
}

class InvalidBackup extends Error {}
type Raw = Record<string, unknown>;

function fail(message: string): never {
  throw new InvalidBackup(message);
}
function object(value: unknown, where: string): Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Raw) : fail(where);
}
function list(value: unknown, where: string): unknown[] {
  return Array.isArray(value) ? value : fail(where);
}
function text(value: unknown, where: string): string {
  return typeof value === 'string' ? value : fail(where);
}
function filled(value: unknown, where: string): string {
  const result = text(value, where);
  return result.trim() ? result : fail(where);
}
function number(value: unknown, where: string, valid: (n: number) => boolean = notNegative): number {
  return typeof value === 'number' && Number.isFinite(value) && valid(value) ? value : fail(where);
}
function unique(ids: string[], where: string) {
  if (new Set(ids).size !== ids.length) fail(where);
}

/** The smallest and largest amounts the forms accept, with room to spare. */
const MIN_AMOUNT = 1e-7;
const MAX_AMOUNT = 1e15;
/** Far deeper than any real recipe; stops files made to exhaust the memory. */
export const MAX_NESTING = 100;

const positive = (n: number) => n >= MIN_AMOUNT && n <= MAX_AMOUNT;
const notNegative = (n: number) => n >= 0 && n <= MAX_AMOUNT;

function readIngredient(value: unknown, index: number): Ingredient {
  const where = `ingrediente ${index + 1}`;
  const raw = object(value, where);
  const kind = INGREDIENT_KINDS.find((entry) => entry === raw.kind);
  if (!kind || !isUnitId(raw.unit)) return fail(where);
  return {
    id: filled(raw.id, where),
    name: filled(raw.name, where),
    kind,
    price: number(raw.price, where),
    quantity: number(raw.quantity, where, positive),
    unit: raw.unit,
    wastePct: number(raw.wastePct, where, (n) => n >= 0 && n < 100),
    note: text(raw.note, where),
    createdAt: number(raw.createdAt, where),
    updatedAt: number(raw.updatedAt, where),
  };
}

function readItem(value: unknown, where: string, ingredients: Map<string, Ingredient>): RecipeItem {
  const raw = object(value, where);
  const id = filled(raw.id, where);
  if (raw.type === 'recipe') {
    return { id, type: 'recipe', recipeId: filled(raw.recipeId, where), portions: number(raw.portions, where, positive) };
  }
  const ingredient = ingredients.get(text(raw.ingredientId, where));
  if (raw.type !== 'ingredient' || !ingredient || !isUnitId(raw.unit)) return fail(where);
  if (!areCompatible(raw.unit, ingredient.unit)) return fail(where);
  return {
    id, type: 'ingredient', ingredientId: ingredient.id, unit: raw.unit, quantity: number(raw.quantity, where, positive),
  };
}

function readRecipe(value: unknown, index: number, ingredients: Map<string, Ingredient>): Recipe {
  const where = `receta ${index + 1}`;
  const raw = object(value, where);
  if (typeof raw.favorite !== 'boolean') return fail(where);
  return {
    id: filled(raw.id, where),
    name: filled(raw.name, where),
    category: text(raw.category, where),
    photo: null,
    portions: number(raw.portions, where, positive),
    profitPct: number(raw.profitPct, where),
    preparation: text(raw.preparation, where),
    favorite: raw.favorite,
    items: list(raw.items, where).map((item) => readItem(item, where, ingredients)),
    extras: list(raw.extras, where).map((entry) => {
      const extra = object(entry, where);
      return { id: filled(extra.id, where), label: filled(extra.label, where), amount: number(extra.amount, where) };
    }),
    createdAt: number(raw.createdAt, where),
    updatedAt: number(raw.updatedAt, where),
  };
}

/** Levels of recipes inside recipes, or infinity when one contains itself. Linear, so a huge file cannot freeze the phone. */
function nesting(recipes: readonly Recipe[]): number {
  const users = new Map<string, string[]>();
  const pending = new Map<string, number>();
  for (const recipe of recipes) {
    const children = recipe.items.flatMap((item) => (item.type === 'recipe' ? [item.recipeId] : []));
    pending.set(recipe.id, children.length);
    for (const child of children) {
      const known = users.get(child);
      if (known) known.push(recipe.id);
      else users.set(child, [recipe.id]);
    }
  }
  let level = recipes.filter((recipe) => !pending.get(recipe.id)).map((recipe) => recipe.id);
  let depth = 0;
  let resolved = 0;
  while (level.length) {
    depth++;
    resolved += level.length;
    const next: string[] = [];
    for (const id of level) {
      for (const user of users.get(id) ?? []) {
        const left = pending.get(user)! - 1;
        pending.set(user, left);
        if (left === 0) next.push(user);
      }
    }
    level = next;
  }
  return resolved === recipes.length ? depth : Infinity;
}

function checkSettings(value: unknown): Settings {
  if (!areSettings(value)) return fail('ajustes');
  const { currencySymbol, decimals, roundTo, theme } = value;
  return { currencySymbol, decimals, roundTo, theme };
}

/** Checks the whole file up front so an import never starts with bad data. */
export function parseBackup(content: string): BackupResult {
  let root: Raw;
  try {
    root = object(JSON.parse(content), '');
  } catch {
    return { ok: false, error: 'El archivo no es un respaldo de Mis Costos.' };
  }
  if (root.app !== APP_ID) return { ok: false, error: 'El archivo no es un respaldo de Mis Costos.' };
  if (typeof root.version === 'number' && root.version > BACKUP_VERSION) {
    return { ok: false, error: 'El respaldo se creó con una versión más nueva. Actualice la aplicación.' };
  }
  try {
    if (root.version !== BACKUP_VERSION) fail('versión');
    const settings = checkSettings(root.settings);
    const ingredients = list(root.ingredients, 'ingredientes').map(readIngredient);
    const ingredientById = new Map(ingredients.map((entry) => [entry.id, entry]));
    const recipes = list(root.recipes, 'recetas').map((entry, index) => readRecipe(entry, index, ingredientById));
    const recipeIds = new Set(recipes.map((entry) => entry.id));
    unique(ingredients.map((entry) => entry.id), 'ingredientes repetidos');
    unique(recipes.map((entry) => entry.id), 'recetas repetidas');
    unique(recipes.flatMap((entry) => entry.items.map((item) => item.id)), 'componentes repetidos');
    unique(recipes.flatMap((entry) => entry.extras.map((extra) => extra.id)), 'costos adicionales repetidos');
    recipes.forEach((recipe, index) => {
      for (const item of recipe.items) {
        if (item.type !== 'recipe') continue;
        if (!recipeIds.has(item.recipeId)) fail(`receta ${index + 1}`);
      }
    });
    if (nesting(recipes) > MAX_NESTING) fail('recetas dentro de recetas');
    const priceHistory = list(root.priceHistory, 'historial').map((entry): PricePoint => {
      const raw = object(entry, 'historial');
      const ingredient = ingredientById.get(text(raw.ingredientId, 'historial'));
      const dimension = raw.dimension;
      if (!ingredient) return fail('historial');
      if (dimension !== 'mass' && dimension !== 'volume' && dimension !== 'count') return fail('historial');
      return {
        ingredientId: ingredient.id, dimension,
        unitCost: number(raw.unitCost, 'historial', (n) => n >= 0), recordedAt: number(raw.recordedAt, 'historial'),
      };
    });
    const photos: Record<string, string> = {};
    for (const [id, data] of Object.entries(object(root.photos, 'fotos'))) {
      // Every JPEG starts with FF D8 FF, which is "/9j/" in base64.
      if (!recipeIds.has(id) || typeof data !== 'string' || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(data)) fail('fotos');
      photos[id] = data as string;
    }
    return { ok: true, backup: { settings, ingredients, recipes, priceHistory, photos } };
  } catch (error) {
    if (!(error instanceof InvalidBackup)) throw error;
    return { ok: false, error: `El respaldo está dañado (${error.message}). No se modificó ningún dato.` };
  }
}
