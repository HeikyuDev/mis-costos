/** Numbers are shown and typed the es-AR way: 1.234.567,89 */
const MAX_INTEGER_DIGITS = 12;
const MAX_DECIMALS = 6;

function group(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Text the way this module writes it: 1.234 or 1.234.567,89 */
const GROUPED = /^[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/;

function render(raw: string, keepZeros = false): string {
  const [integerPart = '', ...rest] = raw.split(',');
  const hasDecimal = raw.includes(',');
  let integer = integerPart.replace(/\D/g, '');
  if (!keepZeros) integer = integer.replace(/^0+(?=\d)/, '');
  integer = integer.slice(0, MAX_INTEGER_DIGITS);
  const decimals = rest.join('').replace(/\D/g, '').slice(0, MAX_DECIMALS);
  if (!integer && !hasDecimal) return '';
  return group(integer || '0') + (hasDecimal ? `,${decimals}` : '');
}

/** Reads a full number in either notation, as found on the clipboard. */
function normalizePasted(text: string): string {
  const clean = text.replace(/[^\d.,]/g, '');
  const dots = clean.split('.').length - 1;
  const commas = clean.split(',').length - 1;
  if (dots && commas) {
    const decimalMark = clean.lastIndexOf('.') > clean.lastIndexOf(',') ? '.' : ',';
    const at = clean.lastIndexOf(decimalMark);
    return `${clean.slice(0, at).replace(/\D/g, '')},${clean.slice(at + 1)}`;
  }
  if (commas > 1) return clean.replace(/,/g, '');
  if (dots > 1) return clean.replace(/\./g, '');
  // A lone dot before exactly three digits is a thousands separator here.
  if (dots === 1) return /^[1-9]\d{0,2}\.\d{3}$/.test(clean) ? clean.replace('.', '') : clean.replace('.', ',');
  return clean;
}

export interface Selection {
  start: number;
  end: number;
}

/** How much of both ends an edit left alone, judging only by the two texts. */
function unchangedEnds(previous: string, next: string) {
  let start = 0;
  while (start < previous.length && start < next.length && previous[start] === next[start]) start++;
  let end = 0;
  while (
    end < previous.length - start &&
    end < next.length - start &&
    previous[previous.length - 1 - end] === next[next.length - 1 - end]
  ) end++;
  return { start, end };
}

/**
 * The same, taken from what was selected before the edit, which tells a paste
 * from a deletion. The selection may be a leftover of an earlier moment, so it
 * is ignored when it does not fit the texts or when a single keystroke explains
 * the edit. Removing a grouping dot is the exception: pasting "1500" over
 * "1.500" looks just like that, and reading it as a paste keeps the value.
 */
function selectedEnds(previous: string, next: string, selection: Selection | undefined) {
  const guess = unchangedEnds(previous, next);
  if (!selection) return guess;
  const { start, end: until } = selection;
  const end = previous.length - until;
  const fits = start >= 0 && start < until && end >= 0 && next.length >= start + end &&
    next.startsWith(previous.slice(0, start)) && next.endsWith(previous.slice(until));
  if (!fits) return guess;
  const inserted = next.length - guess.start - guess.end;
  const removed = previous.slice(guess.start, previous.length - guess.end);
  const keystroke = inserted + removed.length <= 1 && !(removed === '.' && !next.includes('.'));
  return keystroke ? guess : { start, end };
}

/**
 * Next text of a numeric field after an edit. `previous` is what the field was
 * showing, so a dot the user types (decimal mark) is told apart from the
 * grouping dots this function added. `selection` is what was selected in
 * `previous`, when the platform reported it.
 */
export function editNumber(previous: string, next: string, selection?: Selection): string {
  const { start, end } = selectedEnds(previous, next, selection);

  const inserted = next.slice(start, next.length - end);
  const removed = previous.slice(start, previous.length - end);
  const before = next.slice(0, start).replace(/\./g, '');
  const after = next.slice(next.length - end).replace(/\./g, '');

  if (removed === '.' && !inserted) {
    // Deleting a grouping dot means deleting the digit in front of it.
    return render(before.slice(0, -1) + after, true);
  }
  // Deleting the 1 of "1.000" leaves "000", so typing a 2 there gives "2.000".
  if (!inserted) return render(before + after, true);
  // A replacement can share characters with the old text ("1" -> "1.500").
  // Pasted text brings spaces and currencies, and the diff may cut a number in two.
  const whole = inserted.length > 1 ? next.replace(/[^\d.,]/g, '').replace(/^\.+|\.+$/g, '') : next;
  if ((removed || inserted.length > 1) && GROUPED.test(whole)) return render(whole);
  if (inserted.length > 1) {
    const pasted = normalizePasted(inserted);
    if (!before && !after) return render(pasted);
    const taken = before.includes(',') || after.includes(',');
    return render(before + (taken ? pasted.replace(/,/g, '') : pasted) + after);
  }
  if (inserted === '.' || inserted === ',') {
    if (before.includes(',') || after.includes(',')) return render(before + after);
    return render(`${before},${after}`);
  }
  if (!/\d/.test(inserted)) return render(before + after);
  return render(before + inserted + after);
}

/** Tidies what editing may leave behind; meant for when the field loses focus. */
export function normalizeNumber(text: string): string {
  return render(text).replace(/,$/, '');
}

/**
 * Explains a value such as "1,500" when it came from typing "1.500". The dot
 * was read as a decimal mark, which may not be what the person meant.
 */
export function decimalHint(text: string): string | null {
  // Several typed dots end up as more decimals: 1.500.000 reads "1,500000".
  if (!/^[1-9]\d{0,2},\d{3,6}$/.test(text)) return null;
  const digits = text.replace(',', '');
  const read = `Se lee como ${formatNumber(parseNumber(text) ?? 0, MAX_DECIMALS)}.`;
  const decimals = text.length - text.indexOf(',') - 1;
  if (decimals % 3) return `${read} Los miles se escriben sin puntos.`;
  return `${read} Para ${group(digits)}, escriba ${digits} sin ${decimals === 3 ? 'el punto' : 'puntos'}.`;
}

export function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!/^[\d.]*\d[\d.]*(,\d*)?$/.test(trimmed)) return null;
  const value = Number(trimmed.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

/** Rounds half away from zero, hiding binary noise such as 1.005 -> 1.00. */
export function roundTo(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  // Doubles this large have no decimals, and their text form uses exponents.
  if (Math.abs(value) >= 1e15) return Math.trunc(value);
  const rounded = Number(`${Math.round(Number(`${Math.abs(value).toFixed(10)}e${decimals}`))}e-${decimals}`);
  return value < 0 ? -rounded || 0 : rounded;
}

export function formatNumber(value: number, maxDecimals = 2, minDecimals = 0): string {
  const rounded = roundTo(value, maxDecimals);
  const size = Math.abs(rounded);
  const digits = size >= 1e21 ? `${BigInt(size)}.${'0'.repeat(maxDecimals)}` : size.toFixed(maxDecimals);
  const [integer = '0', fraction = ''] = digits.split('.');
  let decimals = fraction;
  while (decimals.length > minDecimals && decimals.endsWith('0')) decimals = decimals.slice(0, -1);
  return `${rounded < 0 ? '-' : ''}${group(integer)}${decimals ? `,${decimals}` : ''}`;
}

/** Three decimals, or three significant digits when that would hide the value. */
export function formatQuantity(value: number): string {
  const size = Math.abs(value);
  const decimals = size > 0 && size < 0.1 ? Math.min(MAX_DECIMALS, 2 - Math.floor(Math.log10(size))) : 3;
  return formatNumber(value, decimals);
}

export function toNumberInput(value: number): string {
  return formatNumber(value, MAX_DECIMALS);
}

export interface MoneyFormat {
  symbol: string;
  decimals: number;
}

export function formatMoney(value: number, { symbol, decimals }: MoneyFormat): string {
  const text = formatNumber(Math.abs(value), decimals, decimals);
  const negative = roundTo(value, decimals) < 0;
  return `${negative ? '-' : ''}${symbol ? `${symbol}\u00A0` : ''}${text}`;
}

/** Unit costs can be tiny; keep enough digits so they never read as zero. */
export function formatUnitMoney(value: number, format: MoneyFormat): string {
  if (!(value > 0 && value < 1)) return formatMoney(value, format);
  // At least two significant digits, up to eight decimals.
  const significant = Math.min(8, 1 - Math.floor(Math.log10(value)));
  return formatMoney(value, { ...format, decimals: Math.max(format.decimals, 4, significant) });
}

export function formatPercent(value: number, decimals = 1): string {
  return `${formatNumber(value, decimals)}\u00A0%`;
}
