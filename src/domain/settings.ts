import { DEFAULT_SETTINGS, type Settings } from './types';

const VALID: { [K in keyof Settings]: (value: unknown) => boolean } = {
  currencySymbol: (value) => typeof value === 'string' && value.length <= 5,
  decimals: (value) => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 4,
  roundTo: (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0,
  theme: (value) => value === 'system' || value === 'light' || value === 'dark',
};

export function areSettings(value: unknown): value is Settings {
  return typeof value === 'object' && value !== null &&
    Object.entries(VALID).every(([key, isValid]) => isValid((value as Record<string, unknown>)[key]));
}

/** A damaged preference falls back to its default; it must never block the app. */
export function readSettings(rows: readonly { key: string; value: string }[]): Settings {
  const settings: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const { key, value } of rows) {
    if (!(key in VALID)) continue;
    try {
      const parsed: unknown = JSON.parse(value);
      if (VALID[key as keyof Settings](parsed)) settings[key] = parsed;
    } catch {
      // Keeps the default.
    }
  }
  return settings as unknown as Settings;
}
