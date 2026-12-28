import { expect, it } from 'vitest';
import plugin from './with-android-release';

it('gives every later version a higher code', () => {
  const versions = ['0.1.0', '0.1.1', '1.0.0', '1.0.1', '1.0.99', '1.1.0', '1.99.99', '2.0.0', '10.0.0'];
  const codes = versions.map(plugin.versionCodeOf);
  expect(codes).toEqual([...codes].sort((a, b) => a - b));
  expect(new Set(codes).size).toBe(versions.length);
  expect(plugin.versionCodeOf('1.0.0')).toBe(10000);
});

it.each(['1.0', '1.0.100', 'v1.0.0', '1.0.0-beta', '', undefined])('refuses %s', (version) => {
  expect(() => plugin.versionCodeOf(version)).toThrow('is not a version');
});
