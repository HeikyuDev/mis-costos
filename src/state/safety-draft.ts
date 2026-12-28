/**
 * Keeps a saved draft only while another app is in front. If Android closes
 * this app meanwhile, the draft stays on disk and is recovered; in every other
 * case, failures included, it must go: a leftover could replace newer data.
 */
export async function withSafetyDraft<T>(write: () => void, open: () => Promise<T>, forget: () => void): Promise<T> {
  write();
  try {
    return await open();
  } finally {
    forget();
  }
}
