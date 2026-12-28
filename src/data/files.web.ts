/** Web is only a development preview: files are downloaded and read by the browser. */
import * as DocumentPicker from 'expo-document-picker';
import * as Print from 'expo-print';

export async function saveBackup(name: string, content: string): Promise<boolean> {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  link.download = name;
  link.click();
  return true;
}

export async function shareBackup(name: string, content: string): Promise<void> {
  await saveBackup(name, content);
}

export async function pickBackup(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*' });
  return result.canceled ? null : ((await result.assets[0]?.file?.text()) ?? null);
}

export async function sharePdf(_name: string, html: string): Promise<void> {
  await Print.printAsync({ html });
}
