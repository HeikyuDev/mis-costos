import { serializeBackup, type Backup } from '@/domain/backup';
import type { Library, Recipe, Settings } from '@/domain/types';

export interface ExportedBackup {
  content: string;
  /** Recipes whose photo file could not be read; the rest of the recipe is included. */
  missingPhotos: number;
}

export async function collectBackup(
  library: Library,
  settings: Settings,
  readPhoto: (name: string) => Promise<string | null>,
  now = new Date(),
): Promise<ExportedBackup> {
  const photos: Record<string, string> = {};
  let missingPhotos = 0;
  for (const recipe of library.recipes) {
    if (!recipe.photo) continue;
    const data = await readPhoto(recipe.photo).catch(() => null);
    if (data) photos[recipe.id] = data;
    else missingPhotos++;
  }
  return { content: serializeBackup({ ...library, settings, photos }, now), missingPhotos };
}

/** Photos go first: if anything fails, the unused files are pruned at the next start. */
export async function storeBackupPhotos(backup: Backup, writePhoto: (base64: string) => Promise<string>): Promise<Recipe[]> {
  const recipes: Recipe[] = [];
  for (const recipe of backup.recipes) {
    const data = backup.photos[recipe.id];
    recipes.push({ ...recipe, photo: data ? await writePhoto(data) : null });
  }
  return recipes;
}
