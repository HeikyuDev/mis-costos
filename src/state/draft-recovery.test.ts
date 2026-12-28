import { expect, it, vi } from 'vitest';
import { emptyRecipeDraft } from '@/domain/drafts';
import { serializeDraft } from '@/domain/saved-draft';
import type { Library } from '@/domain/types';
import { photosInUse, recoverDraft } from './draft-recovery';

const library: Library = { ingredients: [], recipes: [], priceHistory: [] };
const saved = { recipeId: 'r', isNew: true, draft: { ...emptyRecipeDraft(), name: 'Pan', photo: 'old.jpg' } };
const picked = { uri: 'file:///x.jpg', width: 10, height: 10 };
const device = (text: string | null, pendingPhoto = async (): Promise<typeof picked | null> => picked) =>
  ({ read: () => text, clear: vi.fn(), pendingPhoto });

it('does nothing on a normal start', async () => {
  const phone = device(null);
  expect(await recoverDraft(library, phone)).toBeNull();
  expect(phone.clear).not.toHaveBeenCalled();
});

it('returns the recipe with the photo taken meanwhile, and keeps the file until it is saved', async () => {
  const phone = device(serializeDraft(saved));
  expect(await recoverDraft(library, phone)).toEqual({ saved, photo: picked });
  expect(phone.clear).not.toHaveBeenCalled();
});

it('returns the recipe even when the photo is lost', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  expect(await recoverDraft(library, device(serializeDraft(saved), () => Promise.reject(new Error('x'))))).toEqual({ saved, photo: null });
  expect(await recoverDraft(library, device(serializeDraft(saved), async () => null))).toEqual({ saved, photo: null });
  warn.mockRestore();
});

it('throws away a damaged file', async () => {
  const phone = device('{"recipeId":');
  expect(await recoverDraft(library, phone)).toBeNull();
  expect(phone.clear).toHaveBeenCalledOnce();
});

it('keeps the photos of recipes and of the draft', () => {
  expect(photosInUse(library, serializeDraft(saved))).toEqual(new Set(['old.jpg']));
  expect(photosInUse(library, 'damaged')).toEqual(new Set());
  expect(photosInUse(library, null)).toEqual(new Set());
});
