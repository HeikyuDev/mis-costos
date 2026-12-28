import { pointFor } from '@/domain/costing';
import type { Ingredient, IngredientKind, Library, Recipe } from '@/domain/types';
import type { UnitId } from '@/domain/units';

const DAY = 86_400_000;

/** Example data so a new user can explore the app before typing anything. */
export function sampleLibrary(newId: () => string, now: number): Library {
  const ingredients: Ingredient[] = [];
  const priceHistory: Library['priceHistory'] = [];
  const add = (
    name: string, price: number, quantity: number, unit: UnitId, earlier: number[] = [],
    over: { kind?: IngredientKind; wastePct?: number } = {},
  ): string => {
    const entry: Ingredient = {
      id: newId(), name, kind: over.kind ?? 'ingredient', price, quantity, unit, wastePct: over.wastePct ?? 0, note: '',
      createdAt: now, updatedAt: now,
    };
    ingredients.push(entry);
    [...earlier, price].forEach((value, index, all) => {
      const at = now - (all.length - 1 - index) * 30 * DAY;
      priceHistory.push(pointFor({ ...entry, price: value }, at));
    });
    return entry.id;
  };
  const flour = add('Harina de trigo', 1200, 1, 'kg', [980, 1050]);
  const sugar = add('Azúcar', 1350, 1, 'kg', [1300]);
  const butter = add('Manteca', 3400, 200, 'g', [2600, 2950, 3100]);
  const eggs = add('Huevos', 5400, 30, 'unit', [4500, 5100]);
  const lemon = add('Limón', 1800, 1, 'kg', [2100], { wastePct: 45 });
  const milk = add('Leche', 1600, 1, 'l');
  const box = add('Caja para torta', 900, 1, 'unit', [], { kind: 'packaging' });

  const measure = (ingredientId: string, quantity: number, unit: UnitId) =>
    ({ id: newId(), type: 'ingredient', ingredientId, quantity, unit }) as const;
  const recipe = (name: string, over: Partial<Recipe>): Recipe => ({
    id: newId(), name, category: 'Pastelería', photo: null, portions: 8, profitPct: 100, preparation: '',
    favorite: false, items: [], extras: [], createdAt: now, updatedAt: now, ...over,
  });
  const dough = recipe('Masa dulce', {
    category: 'Bases',
    portions: 2,
    profitPct: 60,
    items: [measure(flour, 500, 'g'), measure(butter, 250, 'g'), measure(sugar, 200, 'g'), measure(eggs, 2, 'unit')],
    preparation: '1. Mezclar la manteca con el azúcar.\n2. Incorporar los huevos.\n3. Agregar la harina sin amasar de más.\n4. Enfriar 1 hora.',
  });
  const tart = recipe('Tarta de limón', {
    favorite: true,
    items: [
      { id: newId(), type: 'recipe', recipeId: dough.id, portions: 1 },
      measure(lemon, 600, 'g'), measure(sugar, 250, 'g'), measure(eggs, 4, 'unit'), measure(butter, 80, 'g'), measure(box, 1, 'unit'),
    ],
    extras: [{ id: newId(), label: 'Gas y luz', amount: 600 }],
    preparation: '1. Forrar el molde con la masa y hornear 15 minutos a 180 °C.\n2. Cocinar la crema de limón a fuego bajo.\n3. Rellenar y enfriar 3 horas.',
  });
  const pancakes = recipe('Panqueques', {
    category: 'Desayunos',
    portions: 12,
    profitPct: 120,
    items: [measure(flour, 250, 'g'), measure(milk, 500, 'ml'), measure(eggs, 2, 'unit'), measure(butter, 30, 'g')],
  });
  return { ingredients, recipes: [dough, tart, pancakes], priceHistory };
}
