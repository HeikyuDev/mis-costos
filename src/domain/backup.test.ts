/** Files a person could pick by mistake, that were cut short, or that were made to cause harm. */
import { describe, expect, it } from 'vitest';
import { sampleLibrary } from '@/data/sample';
import { parseBackup, serializeBackup } from './backup';
import { DEFAULT_SETTINGS } from './types';

let id = 0;
const sample = { ...sampleLibrary(() => `id${++id}`, 1e12), settings: DEFAULT_SETTINGS, photos: {} };
const json = serializeBackup(sample, new Date(0));

describe('hostile or damaged backups', () => {
  it('refuses a file cut at any point', () => {
    for (let length = 0; length < json.length; length += 97) expect(parseBackup(json.slice(0, length)).ok).toBe(false);
  });

  const paths: string[][] = [];
  (function walk(value: unknown, path: string[]) {
    if (path.length) paths.push(path);
    if (typeof value === 'object' && value !== null) for (const [key, child] of Object.entries(value)) walk(child, [...path, key]);
  })(JSON.parse(json), []);
  const wrong = [undefined, null, {}, [], 'x', '<script>', -1, 1e308, true];

  it('never throws, whatever single value is replaced', () => {
    for (const path of paths) {
      for (const value of wrong) {
        const raw = JSON.parse(json);
        const parent = path.slice(0, -1).reduce((node, key) => node[key], raw);
        parent[path.at(-1)!] = value;
        const result = parseBackup(JSON.stringify(raw));
        if (!result.ok) expect(result.error).not.toBe('');
        // What is accepted must survive a second trip unchanged.
        else expect(parseBackup(serializeBackup(result.backup, new Date(0)))).toEqual(result);
      }
    }
  });

  it.each([
    ['zero quantity', (raw: any) => { raw.ingredients[0].quantity = 0; }],
    ['a quantity too small to divide by', (raw: any) => { raw.ingredients[0].quantity = 5e-324; }],
    ['an absurd price', (raw: any) => { raw.ingredients[0].price = 1e300; }],
    ['full waste', (raw: any) => { raw.ingredients[0].wastePct = 100; }],
    ['zero portions', (raw: any) => { raw.recipes[0].portions = 0; }],
    ['a blank name', (raw: any) => { raw.recipes[0].name = '  '; }],
    ['a photo of an unknown recipe', (raw: any) => { raw.photos.nobody = '/9j/AAAA'; }],
    ['a photo that is a web address', (raw: any) => { raw.photos[raw.recipes[0].id] = 'https://example.com/x.jpg'; }],
    ['an unknown theme', (raw: any) => { raw.settings.theme = 'neon'; }],
    ['a recipe inside itself', (raw: any) => { raw.recipes[0].items.push({ id: 'me', type: 'recipe', recipeId: raw.recipes[0].id, portions: 1 }); }],
    ['the same component id twice', (raw: any) => { raw.recipes[0].items.push(raw.recipes[0].items[0]); }],
    ['recipes nested without end', (raw: any) => {
      for (let level = 0; level < 5000; level++) {
        raw.recipes.push({ ...raw.recipes[0], id: `n${level}`, extras: [], items: level ? [{ id: `c${level}`, type: 'recipe', recipeId: `n${level - 1}`, portions: 1 }] : [] });
      }
    }],
  ])('refuses %s', (_, change) => {
    const raw = JSON.parse(json);
    change(raw);
    expect(parseBackup(JSON.stringify(raw)).ok).toBe(false);
  });

  it('reads many recipes built on the same base quickly', () => {
    const raw = JSON.parse(json);
    const recipe = { ...raw.recipes[0], extras: [], items: [] };
    raw.photos = {};
    raw.recipes = [{ ...recipe, id: 'base' }];
    for (let index = 0; index < 40_000; index++) {
      raw.recipes.push({ ...recipe, id: `f${index}`, items: [{ id: `u${index}`, type: 'recipe', recipeId: 'base', portions: 1 }] });
    }
    const content = JSON.stringify(raw);
    const started = performance.now();
    expect(parseBackup(content).ok).toBe(true);
    expect(performance.now() - started).toBeLessThan(2000);
  }, 60_000);

  it('keeps names that look like code as plain text', () => {
    const raw = JSON.parse(json);
    raw.recipes[0].name = "'); DROP TABLE recipes; --";
    const result = parseBackup(JSON.stringify(raw));
    expect(result.ok && result.backup.recipes[0]!.name).toBe("'); DROP TABLE recipes; --");
  });
});
