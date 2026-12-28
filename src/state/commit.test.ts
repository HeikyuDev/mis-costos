import { expect, it, vi } from 'vitest';
import { commit } from './commit';

it('reports a failed write as a failure', async () => {
  const reload = vi.fn();
  await expect(commit(() => Promise.reject(new Error('disk')), reload, vi.fn())).rejects.toThrow('disk');
  expect(reload).not.toHaveBeenCalled();
});

it('reports a saved change that could not be refreshed as saved', async () => {
  const notRefreshed = vi.fn(async () => undefined);
  await expect(commit(async () => 'id', () => Promise.reject(new Error('read')), notRefreshed)).resolves.toBe('id');
  expect(notRefreshed).toHaveBeenCalledOnce();
});

it('retries the refresh once before saying anything', async () => {
  const notRefreshed = vi.fn(async () => undefined);
  const reload = vi.fn().mockRejectedValueOnce(new Error('busy')).mockResolvedValue(undefined);
  await commit(async () => 1, reload, notRefreshed);
  expect(reload).toHaveBeenCalledTimes(2);
  expect(notRefreshed).not.toHaveBeenCalled();
});
