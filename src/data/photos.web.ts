/** Web is only a development preview: the reference is the image itself. */
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

const PREFIX = 'data:image/jpeg;base64,';

export function photoUri(name: string): string {
  return name;
}

export async function storePhoto(uri: string, width: number, height: number): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > 1280) context.resize(width >= height ? { width: 1280 } : { height: 1280 });
  const saved = await (await context.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.75, base64: true });
  return PREFIX + saved.base64;
}

export async function readPhoto(name: string): Promise<string | null> {
  return name.startsWith(PREFIX) ? name.slice(PREFIX.length) : null;
}

export async function writePhoto(base64: string): Promise<string> {
  return PREFIX + base64;
}

export function prunePhotos(_inUse: ReadonlySet<string>): void {}
