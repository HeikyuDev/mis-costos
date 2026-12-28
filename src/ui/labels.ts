import type { IngredientSort, RecipeSort } from '@/domain/search';
import type { IngredientKind } from '@/domain/types';
import type { IconName } from './components';

export const KINDS: Record<IngredientKind, { one: string; many: string; icon: IconName }> = {
  ingredient: { one: 'Ingrediente', many: 'Ingredientes', icon: 'food-apple-outline' },
  packaging: { one: 'Envase', many: 'Envases', icon: 'package-variant-closed' },
  other: { one: 'Otro', many: 'Otros', icon: 'dots-horizontal' },
};

export const RECIPE_SORTS: Record<RecipeSort, string> = {
  name: 'Nombre', recent: 'Más recientes', cost: 'Mayor costo por porción', price: 'Mayor precio por porción',
};

export const INGREDIENT_SORTS: Record<IngredientSort, string> = {
  name: 'Nombre', recent: 'Más recientes', price: 'Mayor precio de compra',
};

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}
