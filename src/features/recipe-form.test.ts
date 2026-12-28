import { describe, expect, it } from 'vitest';
import { sampleLibrary } from '@/data/sample';
import { emptyRecipeDraft, recipeToDraft, validateRecipe } from '@/domain/drafts';
import {
  addExtra, addItem, availableRecipes, edit, openForm, preview, removeExtra, removeItem, updateExtra, updateItem,
} from './recipe-form';

let id = 0;
const newId = () => `n${++id}`;
const library = sampleLibrary(newId, 1e12);
const [dough, tart, pancakes] = library.recipes;
const flour = library.ingredients[0]!;

describe('recipe editor', () => {
  it('opens a new, a stored, a deleted and a recovered recipe', () => {
    expect(openForm(library, undefined, () => 'fresh')).toMatchObject({ recipeId: 'fresh', isNew: true, dirty: false });
    expect(openForm(library, tart!.id, newId)).toMatchObject({ recipeId: tart!.id, isNew: false, dirty: false, draft: { name: 'Tarta de limón' } });
    expect(openForm(library, 'gone', () => 'fresh')).toMatchObject({ recipeId: 'fresh', isNew: true });
    const saved = { recipeId: 'r', isNew: true, draft: { ...emptyRecipeDraft(), name: 'Pan' } };
    // Dirty from the start: leaving must ask, since nothing is stored yet.
    expect(openForm(library, undefined, newId, saved)).toMatchObject({ ...saved, dirty: true });
  });
  it('clears only the errors of what was edited', () => {
    const form = { ...openForm(library, undefined, newId), errors: { name: 'x', portions: 'x', 'item:a': 'x', 'extra:b': 'x' } };
    expect(Object.keys(edit(form, { name: 'Pan' }).errors)).toEqual(['portions', 'item:a', 'extra:b']);
    expect(Object.keys(removeItem(form, 'a').errors)).toEqual(['name', 'portions', 'extra:b']);
    expect(Object.keys(removeExtra(form, 'b').errors)).toEqual(['name', 'portions', 'item:a']);
    expect(edit(form, { name: 'Pan' }).dirty).toBe(true);
  });
  it('adds, changes and removes parts, with live totals', () => {
    let form = openForm(library, undefined, () => 'new');
    form = addItem(form, { id: 'f', type: 'ingredient', ingredientId: flour.id, quantity: '', unit: 'g' });
    expect(preview(form, library, 0).cost.total).toBe(0);
    form = updateItem(form, { id: 'f', type: 'ingredient', ingredientId: flour.id, quantity: '500', unit: 'g' });
    form = updateExtra(addExtra(form, 'x'), { id: 'x', label: 'Gas', amount: '200' });
    form = edit(form, { name: 'Pan', portions: '4', profitPct: '50' });
    const { pricing, hasPortions } = preview(form, library, 0);
    // The example of the README.
    expect(pricing).toMatchObject({ cost: 800, total: 1200, portionPrice: 300 });
    expect(hasPortions).toBe(true);
    expect(validateRecipe(form.draft, library.ingredients)).toMatchObject({ ok: true, value: { portions: 4, profitPct: 50 } });
    form = removeExtra(removeItem(form, 'f'), 'x');
    expect(form.draft).toMatchObject({ items: [], extras: [] });
  });
  it('has no portion price without portions, and shows the plain total', () => {
    for (const portions of ['', '0', '0,0']) {
      const form = edit(openForm(library, dough!.id, newId), { portions, profitPct: '0' });
      const { hasPortions, pricing } = preview(form, library, 1000);
      expect(hasPortions).toBe(false);
      expect(pricing.total).toBeCloseTo(pricing.cost);
    }
  });
  it('prices the version on screen, not the stored one', () => {
    const form = edit(openForm(library, dough!.id, newId), { items: recipeToDraft(dough!).items.slice(0, 1) });
    expect(preview(form, library, 0).cost.total).toBe(600);
  });
  it('offers only recipes that would not contain themselves', () => {
    const names = (recipeId: string) => availableRecipes(library.recipes, recipeId).map((entry) => entry.name);
    expect(names(dough!.id)).toEqual([pancakes!.name]);
    expect(names(tart!.id)).toEqual([dough!.name, pancakes!.name]);
    expect(names('new')).toHaveLength(3);
  });
});
