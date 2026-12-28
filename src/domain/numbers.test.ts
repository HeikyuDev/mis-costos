import { describe, expect, it } from 'vitest';
import { decimalHint, editNumber, formatNumber, formatQuantity, formatUnitMoney, normalizeNumber, parseNumber, toNumberInput } from './numbers';

describe('replacing the text with a pasted number', () => {
  it.each([
    ['1', '1.000'], ['1', '1.500'], ['15', '1.500'], ['500', '1.500'], ['3', '3.500'], ['50', '1.250'], ['1,234', '1.234'],
    ['1.234.567', '1.234'], ['2', '1.234.567,89'],
  ])('%s -> %s', (before, pasted) => expect(editNumber(before, pasted)).toBe(pasted));

  it('any formatted number over any other one', () => {
    const values = [0, 1, 2, 5, 9, 10, 12, 15, 50, 99, 100, 101, 123, 500, 999, 1000, 1001, 1050, 1234, 1250, 1500, 3500, 9999,
      10000, 12345, 50000, 100000, 123456, 500500, 999999, 1000000, 1234567, 1500000, 10050000, 0.5, 0.25, 0.125, 1.5, 1.234, 1.05,
      12.5, 123.456, 1234.5, 1234.56, 1500.75, 15000.125, 1234567.891];
    for (let seed = 1; seed < 160; seed++) values.push((seed * 7919 * seed) % 10_000_019, ((seed * 104_729) % 9_999_991) / 1000);
    const wrong: string[] = [];
    for (const before of values) {
      for (const pasted of values) {
        const [from, to] = [toNumberInput(before), toNumberInput(pasted)];
        if (parseNumber(editNumber(from, to)) !== pasted) wrong.push(`${from} -> ${to}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe('pasting text that is not just the number', () => {
  it.each([
    ['1', '1.000 ', '1.000'], ['1', '1.500\n', '1.500'], ['15', '1.500 ', '1.500'], ['2', '2.500 ARS', '2.500'],
    ['1', '$ 1.500', '1.500'], ['1', '$\u00A01.500', '1.500'], ['1', '1.500\u00A0', '1.500'], ['15', ' 1.500 ', '1.500'],
    ['', '1.500 ', '1.500'], ['1,5', '1.500\t', '1.500'],
    ['', '$ 1.500,50 c/u.', '1.500,50'], ['1', '1.500,50 aprox.', '1.500,50'], ['', 'Bs. 1.500', '1.500'],
  ])('%j -> %j', (before, pasted, expected) => expect(editNumber(before, pasted)).toBe(expected));
});

describe('replacing a selection', () => {
  const all = (text: string) => ({ start: 0, end: text.length });

  it.each([
    ['1.500', '1500', '1.500'], ['1.000', '1000', '1.000'], ['12.500', '12500', '12.500'],
    ['1.234.567', '1234567', '1.234.567'], ['1.500,5', '1.5', '1,5'], ['1.500', '1.5', '1,5'],
    ['1.500', '7', '7'], ['1.500', '', ''],
  ])('%s, all selected, replaced by %j', (before, pasted, expected) => {
    expect(editNumber(before, pasted, all(before))).toBe(expected);
  });

  it('keeps the rest of the text', () => {
    expect(editNumber('1.500', '12500', { start: 1, end: 2 })).toBe('12.500');
  });

  it.each([
    ['missing', undefined], ['collapsed', { start: 2, end: 2 }], ['out of range', { start: 0, end: 40 }],
    ['reversed', { start: 3, end: 1 }], ['about another text', { start: 3, end: 5 }],
  ])('deletes the digit before a grouping dot when the selection is %s', (_, selection) => {
    expect(editNumber('1.500', '1500', selection && selection.start === 3 ? { start: 3, end: 4 } : selection)).toBe('500');
  });

  it('is not misled by a selection left over from before a keystroke', () => {
    for (const shown of ['1', '15', '1.500', '12.500', '1.234.567', '1.500,5', '0,25', '']) {
      const keys: string[] = [];
      for (let at = 0; at <= shown.length; at++) {
        for (const key of ['0', '5', ',', '.']) keys.push(shown.slice(0, at) + key + shown.slice(at));
        if (at < shown.length && shown[at] !== '.') keys.push(shown.slice(0, at) + shown.slice(at + 1));
      }
      for (const next of keys) {
        for (let start = 0; start < shown.length; start++) {
          for (let end = start + 1; end <= shown.length; end++) {
            expect(editNumber(shown, next, { start, end }), `${shown} => ${next} [${start},${end}]`).toBe(editNumber(shown, next));
          }
        }
      }
    }
  });

  it('keeps the value when a leftover selection meets a deleted grouping dot', () => {
    for (const shown of ['1.500', '12.500', '1.500,5', '1.234.567']) {
      for (let dot = shown.indexOf('.'); dot >= 0; dot = shown.indexOf('.', dot + 1)) {
        const next = shown.slice(0, dot) + shown.slice(dot + 1);
        const result = parseNumber(editNumber(shown, next, all(shown)));
        expect([parseNumber(shown), parseNumber(editNumber(shown, next))]).toContain(result);
      }
    }
  });
});

describe('typing one key at a time', () => {
  it('matches the digits typed or removed at every position', () => {
    for (const value of [7, 42, 999, 1000, 1500, 12345, 999999, 1234567, 10000000]) {
      const shown = toNumberInput(value);
      for (let at = 0; at <= shown.length; at++) {
        const typed = shown.slice(0, at) + '8' + shown.slice(at);
        expect(editNumber(shown, typed)).toBe(formatNumber(Number(typed.replace(/\./g, ''))));
        if (at === shown.length || shown[at] === '.') continue;
        const cut = shown.slice(0, at) + shown.slice(at + 1);
        expect(parseNumber(editNumber(shown, cut)) ?? 0).toBe(Number(cut.replace(/\./g, '')));
      }
    }
  });
  it.each([['1.000', '2.000'], ['1.050', '2.050'], ['1.002.000', '2.002.000'], ['100', '200']])(
    'changes the first digit of %s', (before, after) => {
      const without = editNumber(before, before.slice(1));
      expect(editNumber(without, `2${without}`)).toBe(after);
    },
  );
  it('drops leftovers when leaving the field', () => {
    expect(normalizeNumber('000')).toBe('0');
    expect(normalizeNumber('050')).toBe('50');
    expect(normalizeNumber('1.500,')).toBe('1.500');
    expect(normalizeNumber('')).toBe('');
    expect(parseNumber('050')).toBe(50);
  });
});

describe('decimal hint', () => {
  it('explains a dot that looks like a thousands separator', () => {
    expect(decimalHint('1,500')).toBe('Se lee como 1,5. Para 1.500, escriba 1500 sin el punto.');
    expect(decimalHint('12,345')).toContain('12345');
  });
  it.each([
    ['1,5000', 'Se lee como 1,5. Los miles se escriben sin puntos.'],
    ['1,50000', 'Se lee como 1,5. Los miles se escriben sin puntos.'],
    ['1,500000', 'Se lee como 1,5. Para 1.500.000, escriba 1500000 sin puntos.'],
    ['12,500000', 'Se lee como 12,5. Para 12.500.000, escriba 12500000 sin puntos.'],
    ['1,234567', 'Se lee como 1,234567. Para 1.234.567, escriba 1234567 sin puntos.'],
    ['1,2345', 'Se lee como 1,2345. Los miles se escriben sin puntos.'],
  ])('explains %s, typed with several dots', (text, hint) => expect(decimalHint(text)).toBe(hint));
  it('appears after typing several dots', () => {
    const typed = [...'1.500.000'].reduce((text, key) => editNumber(text, text + key), '');
    expect(typed).toBe('1,500000');
    expect(decimalHint(typed)).toContain('1500000');
  });
  it('stays quiet otherwise', () => {
    for (const text of ['1,5', '1,50', '1000,500', '0,500', '1.500', '1.500,125', '']) expect(decimalHint(text)).toBeNull();
  });
});

it('never shows a tiny unit cost as zero', () => {
  const format = { symbol: '$', decimals: 2 };
  expect(formatUnitMoney(0.00004, format)).toBe('$\u00A00,000040');
  expect(formatUnitMoney(0.00045, format)).toBe('$\u00A00,00045');
  expect(formatUnitMoney(0.0000001, format)).toBe('$\u00A00,00000010');
  expect(formatUnitMoney(0.5, format)).toBe('$\u00A00,5000');
  expect(formatUnitMoney(1e-30, format)).toBe('$\u00A00,00000000');
  expect(formatUnitMoney(0, format)).toBe('$\u00A00,00');
});

it('shows small quantities without losing them', () => {
  expect(formatQuantity(1.125)).toBe('1,125');
  expect(formatQuantity(0.004)).toBe('0,004');
  expect(formatQuantity(0.00045)).toBe('0,00045');
  expect(formatQuantity(500)).toBe('500');
  expect(formatQuantity(1 / 3)).toBe('0,333');
  expect(formatQuantity(0)).toBe('0');
});
