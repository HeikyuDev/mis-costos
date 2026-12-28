import type { Recovered } from './draft-recovery';

/** Hands the recovered recipe from start-up to the editor. */
let recovered: Recovered | null = null;

export function setRecoveredDraft(value: Recovered): void {
  recovered = value;
}

/** Can be read more than once: React may prepare a screen, drop it and prepare it again. */
export function recoveredDraft(): Recovered | null {
  return recovered;
}
