import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

const JSON_TYPE = 'application/json';

async function cacheFile(name: string): Promise<File> {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  return file;
}

export async function shareBackup(name: string, content: string): Promise<void> {
  const file = await cacheFile(name);
  await file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType: JSON_TYPE, dialogTitle: 'Compartir respaldo' });
}

/** Returns false when the user closes the folder picker. */
export async function saveBackup(name: string, content: string): Promise<boolean> {
  let directory: Directory;
  try {
    directory = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (/cancel/i.test(String(error))) return false;
    throw error;
  }
  const file = directory.createFile(name, JSON_TYPE);
  try {
    await file.write(content);
  } catch (error) {
    // A cut-off file would look like a valid backup.
    try {
      file.delete();
    } catch (cleanup) {
      console.warn('Could not delete the partial backup', cleanup);
    }
    throw error;
  }
  return true;
}

export async function pickBackup(): Promise<string | null> {
  // Some file managers do not recognise JSON, so the content is checked instead.
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (result.canceled || !result.assets[0]) return null;
  const file = new File(result.assets[0].uri);
  try {
    return await file.text();
  } finally {
    file.delete();
  }
}

export async function sharePdf(name: string, html: string): Promise<void> {
  const printed = await Print.printToFileAsync({ html });
  const file = await cacheFile(`${name}.pdf`);
  await new File(printed.uri).move(file);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', dialogTitle: 'Compartir receta' });
}
