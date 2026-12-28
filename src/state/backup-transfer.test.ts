import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { connect, type FailingConnection } from '@/data/test-connection';
import { Database } from '@/data/database';
import { Repository } from '@/data/repository';
import { sampleLibrary } from '@/data/sample';
import { parseBackup } from '@/domain/backup';
import { DEFAULT_SETTINGS } from '@/domain/types';
import { collectBackup, storeBackupPhotos } from './backup-transfer';

async function phone() {
  let id = 0;
  const photos = new Map<string, string>();
  const connection: FailingConnection = connect(new DatabaseSync(':memory:'));
  const repo = new Repository(await Database.open(connection), () => `x${++id}`);
  return {
    connection, repo, photos,
    readPhoto: async (name: string) => photos.get(name) ?? null,
    writePhoto: async (data: string) => { const name = `p${photos.size}.jpg`; photos.set(name, data); return name; },
  };
}

async function filledPhone() {
  const device = await phone();
  let id = 0;
  const library = sampleLibrary(() => `s${++id}`, 1e12);
  library.recipes[0]!.photo = await device.writePhoto('/9j/AAAA');
  library.recipes[1]!.photo = await device.writePhoto('/9j/BBBB==');
  await device.repo.replaceAll({ ...library, settings: { ...DEFAULT_SETTINGS, currencySymbol: 'Bs', roundTo: 50, theme: 'dark' } });
  return device;
}

it('moves everything to another phone: recipes, sub-recipes, photos, history and settings', async () => {
  const [from, to] = [await filledPhone(), await phone()];
  const original = await from.repo.load();
  const { content, missingPhotos } = await collectBackup(original.library, original.settings, from.readPhoto);
  expect(missingPhotos).toBe(0);
  const parsed = parseBackup(content);
  if (!parsed.ok) throw new Error(parsed.error);
  await to.repo.replaceAll({ ...parsed.backup, recipes: await storeBackupPhotos(parsed.backup, to.writePhoto) });
  const moved = await to.repo.load();

  const withData = (loaded: typeof moved, photos: Map<string, string>) => ({
    ...loaded, library: { ...loaded.library, recipes: loaded.library.recipes.map((r) => ({ ...r, photo: r.photo && photos.get(r.photo) })) },
  });
  expect(withData(moved, to.photos)).toEqual(withData(original, from.photos));
  // A second export is identical, so nothing drifts from phone to phone.
  const again = await collectBackup(moved.library, moved.settings, to.readPhoto, new Date(0));
  expect(again.content).toBe((await collectBackup(original.library, original.settings, from.readPhoto, new Date(0))).content);
});

it('counts missing or unreadable photos and still exports the recipes', async () => {
  const device = await filledPhone();
  const { library, settings } = await device.repo.load();
  device.photos.delete('p0.jpg');
  const result = await collectBackup(library, settings, async (name) => {
    if (name === 'p1.jpg') throw new Error('damaged');
    return device.readPhoto(name);
  });
  expect(result.missingPhotos).toBe(2);
  const parsed = parseBackup(result.content);
  expect(parsed.ok && parsed.backup.recipes).toHaveLength(library.recipes.length);
});

it('keeps the current data when a photo cannot be written', async () => {
  const device = await filledPhone();
  const before = await device.repo.load();
  const parsed = parseBackup((await collectBackup(before.library, before.settings, device.readPhoto)).content);
  if (!parsed.ok) throw new Error(parsed.error);
  await expect(storeBackupPhotos(parsed.backup, () => Promise.reject(new Error('full')))).rejects.toThrow('full');
  expect(await device.repo.load()).toEqual(before);
});

it('keeps the current data whichever statement of the import fails', async () => {
  const device = await filledPhone();
  const before = await device.repo.load();
  let failures = 0;
  for (let at = 1; ; at++) {
    device.connection.failAt = at;
    const failed = await device.repo.replaceAll({ ...before.library, ingredients: before.library.ingredients, settings: DEFAULT_SETTINGS }).then(() => false, () => true);
    device.connection.failAt = 0;
    if (!failed) break;
    failures++;
    expect(await device.repo.load()).toEqual(before);
  }
  expect(failures).toBeGreaterThan(40);
});
