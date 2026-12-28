import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { defaultDatabaseDirectory } from 'expo-sqlite';
import { createZip, type ZipEntry } from '@/domain/zip';
import { DATABASE_NAME } from './database';
import { listPhotos } from './photos';

/**
 * Shares the raw files when the database cannot be opened, so the only copy of
 * the data can leave the phone. An interrupted write can only be undone with the
 * -journal file (or -wal, depending on the mode), so those travel too.
 */
export async function shareRescueCopy(): Promise<void> {
  const folder = String(defaultDatabaseDirectory);
  const directory = folder.startsWith('file:') ? folder : `file://${folder}`;
  const entries: ZipEntry[] = [];
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    const file = new File(directory, DATABASE_NAME + suffix);
    if (file.exists) entries.push({ name: file.name, data: await file.bytes() });
  }
  if (!entries.length) throw new Error('There is no database file');
  for (const photo of listPhotos()) {
    try {
      entries.push({ name: `photos/${photo.name}`, data: await photo.bytes() });
    } catch (error) {
      // One unreadable photo must not hold back the recipes.
      console.warn('Photo left out of the rescue copy', error);
    }
  }
  const zip = new File(Paths.cache, 'mis-costos-rescate.zip');
  await zip.write(createZip(entries));
  await Sharing.shareAsync(zip.uri, { mimeType: 'application/zip', dialogTitle: 'Guardar copia de rescate' });
}
