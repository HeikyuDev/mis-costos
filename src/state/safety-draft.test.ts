import { expect, it, vi } from 'vitest';
import { withSafetyDraft } from './safety-draft';

it('keeps the draft while the camera is open and forgets it afterwards', async () => {
  let stored = false;
  const result = await withSafetyDraft(
    () => { stored = true; },
    async () => { expect(stored).toBe(true); return 'photo'; },
    () => { stored = false; },
  );
  expect(result).toBe('photo');
  expect(stored).toBe(false);
});

it('forgets the draft when the camera cannot open', async () => {
  const forget = vi.fn();
  await expect(withSafetyDraft(vi.fn(), () => Promise.reject(new Error('no camera')), forget)).rejects.toThrow('no camera');
  expect(forget).toHaveBeenCalledOnce();
});
