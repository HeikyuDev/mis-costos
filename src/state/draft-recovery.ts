import { parseSavedDraft, savedDraftPhoto, type SavedDraft } from '@/domain/saved-draft';
import type { Library } from '@/domain/types';

export interface PickedPhoto {
  uri: string;
  width: number;
  height: number;
}

export interface Recovered {
  saved: SavedDraft;
  /** Photo taken while the app was closed, not stored yet. */
  photo: PickedPhoto | null;
}

/** Looks for a recipe that was being edited when Android closed the app behind the camera. */
export async function recoverDraft(library: Library, device: {
  read(): string | null;
  clear(): void;
  pendingPhoto(): Promise<PickedPhoto | null>;
}): Promise<Recovered | null> {
  const text = device.read();
  if (text === null) return null;
  const saved = parseSavedDraft(text, library);
  if (!saved) {
    device.clear();
    return null;
  }
  // The typed recipe matters more than the photo, so losing the photo is not a failure.
  const photo = await device.pendingPhoto().catch((error: unknown) => {
    console.warn('Could not recover the photo', error);
    return null;
  });
  return { saved, photo };
}

/** Photos the start-up clean-up must keep. */
export function photosInUse(library: Library, draftText: string | null): Set<string> {
  const photos = new Set(library.recipes.flatMap((recipe) => recipe.photo ?? []));
  const draftPhoto = draftText === null ? null : savedDraftPhoto(draftText);
  if (draftPhoto) photos.add(draftPhoto);
  return photos;
}
