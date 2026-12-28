import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

const MAX_SIDE = 1280;

function folder(): Directory {
  const directory = new Directory(Paths.document, 'photos');
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  return directory;
}

export function photoUri(name: string): string {
  return new File(folder(), name).uri;
}

/** Copies a picked image into the app, reduced so backups stay small. */
export async function storePhoto(uri: string, width: number, height: number): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > MAX_SIDE) {
    context.resize(width >= height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.75 });
  const name = `${randomUUID()}.jpg`;
  await new File(saved.uri).move(new File(folder(), name));
  return name;
}

export async function readPhoto(name: string): Promise<string | null> {
  const file = new File(folder(), name);
  return file.exists ? file.base64() : null;
}

export async function writePhoto(base64: string): Promise<string> {
  const name = `${randomUUID()}.jpg`;
  await new File(folder(), name).write(base64, { encoding: 'base64' });
  return name;
}

export function listPhotos(): File[] {
  return folder().list().filter((entry) => entry instanceof File);
}

/** Deletes files no recipe points to, such as photos of abandoned drafts. */
export function prunePhotos(inUse: ReadonlySet<string>): void {
  for (const photo of listPhotos()) if (!inUse.has(photo.name)) photo.delete();
}
