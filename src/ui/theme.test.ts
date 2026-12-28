import { describe, expect, it } from 'vitest';
import { palettes, type Palette, type Scheme } from './theme';

function channels(hex: string): number[] {
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
}
function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const text: [keyof Palette, keyof Palette][] = [
  ['text', 'background'], ['text', 'surface'], ['text', 'surfaceMuted'],
  ['textMuted', 'background'], ['textMuted', 'surface'], ['textMuted', 'surfaceMuted'],
  ['primary', 'background'], ['primary', 'surface'], ['onPrimary', 'primary'], ['onPrimarySoft', 'primarySoft'],
  ['danger', 'surface'], ['danger', 'background'],
];
const graphics: [keyof Palette, keyof Palette][] = [['fieldBorder', 'surface'], ['chart', 'surface'], ['fieldBorder', 'background']];

describe.each<Scheme>(['light', 'dark'])('%s palette', (scheme) => {
  const palette = palettes[scheme];
  it.each(text)('%s on %s is readable', (front, back) => {
    expect(contrast(palette[front], palette[back])).toBeGreaterThanOrEqual(4.5);
  });
  it.each(graphics)('%s on %s is visible', (front, back) => {
    expect(contrast(palette[front], palette[back])).toBeGreaterThanOrEqual(3);
  });
  it('stays muted', () => {
    for (const value of Object.values(palette).filter((entry) => entry.startsWith('#'))) {
      const rgb = channels(value);
      expect(Math.max(...rgb) - Math.min(...rgb)).toBeLessThan(0.36);
    }
  });
});
