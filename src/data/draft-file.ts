import { File, Paths } from 'expo-file-system';

const file = () => new File(Paths.document, 'recipe-draft.json');

export function readDraftFile(): string | null {
  const saved = file();
  return saved.exists ? saved.textSync() : null;
}

export function writeDraftFile(content: string): void {
  file().writeSync(content);
}

export function deleteDraftFile(): void {
  const saved = file();
  if (saved.exists) saved.delete();
}
