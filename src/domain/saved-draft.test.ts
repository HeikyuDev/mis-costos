import { describe, expect, it } from 'vitest';
import { sampleLibrary } from '@/data/sample';
import { emptyRecipeDraft, recipeToDraft } from './drafts';
import { parseSavedDraft, savedDraftPhoto, serializeDraft } from './saved-draft';

let id = 0;
const library = sampleLibrary(() => `i${++id}`, 1e12);
const [dough, tart] = library.recipes;

describe('draft kept while the camera is open', () => {
  it('comes back as it was', () => {
    const saved = { recipeId: tart!.id, isNew: false, draft: { ...recipeToDraft(tart!), name: 'Otra', photo: 'a.jpg' } };
    expect(parseSavedDraft(serializeDraft(saved), library)).toEqual(saved);
    expect(savedDraftPhoto(serializeDraft(saved))).toBe('a.jpg');
  });
  it('turns into a new recipe when the original was deleted', () => {
    const saved = serializeDraft({ recipeId: 'gone', isNew: false, draft: { ...emptyRecipeDraft(), name: 'Pan' } });
    expect(parseSavedDraft(saved, library)).toMatchObject({ isNew: true, draft: { name: 'Pan' } });
  });
  it('drops components that no longer exist or would contain the recipe', () => {
    const draft = recipeToDraft(dough!);
    draft.items.push({ id: 'x', type: 'ingredient', ingredientId: 'gone', quantity: '1', unit: 'g' });
    draft.items.push({ id: 'y', type: 'recipe', recipeId: 'gone', portions: '1' });
    draft.items.push({ id: 'z', type: 'recipe', recipeId: tart!.id, portions: '1' });
    const restored = parseSavedDraft(serializeDraft({ recipeId: dough!.id, isNew: false, draft }), library);
    expect(restored?.draft.items).toEqual(recipeToDraft(dough!).items);
  });
  it('ignores damaged files', () => {
    for (const text of ['', '{', '[]', '{"recipeId":"a"}', '{"recipeId":"a","isNew":true,"draft":{"name":1}}',
      JSON.stringify({ recipeId: 'a', isNew: true, draft: { ...emptyRecipeDraft(), items: [{ type: 'ingredient' }] } })]) {
      expect(parseSavedDraft(text, library)).toBeNull();
    }
    expect(savedDraftPhoto('{')).toBeNull();
  });
});
