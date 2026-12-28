import { expect, it, vi } from 'vitest';
import { OneAtATime } from './one-at-a-time';

it('runs a double tap once', async () => {
  const save = vi.fn(() => new Promise<void>((resolve) => setTimeout(resolve, 5)));
  const gate = new OneAtATime();
  await Promise.all([gate.run(save), gate.run(save), gate.run(save)]);
  expect(save).toHaveBeenCalledOnce();
});

it('accepts a new attempt after a failure', async () => {
  const gate = new OneAtATime();
  await expect(gate.run(() => Promise.reject(new Error('disk')))).rejects.toThrow('disk');
  const retry = vi.fn(async () => undefined);
  await gate.run(retry);
  expect(retry).toHaveBeenCalledOnce();
});
