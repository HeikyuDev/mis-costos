/** Web is only a development preview: the browser's own storage is enough. */
const KEY = 'recipe-draft';

export function readDraftFile(): string | null {
  return localStorage.getItem(KEY);
}

export function writeDraftFile(content: string): void {
  localStorage.setItem(KEY, content);
}

export function deleteDraftFile(): void {
  localStorage.removeItem(KEY);
}
