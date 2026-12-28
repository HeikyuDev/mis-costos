/**
 * Writes, then refreshes what the screens show. Once the write is done the
 * change is saved, so a failed refresh is told apart and never looks like a
 * failed save.
 */
export async function commit<T>(
  write: () => Promise<T>,
  refresh: () => Promise<unknown>,
  onNotRefreshed: () => Promise<void>,
): Promise<T> {
  const result = await write();
  try {
    await refresh().catch(refresh);
  } catch (error) {
    console.error(error);
    await onNotRefreshed();
  }
  return result;
}
