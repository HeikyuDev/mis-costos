export type Dimension = 'mass' | 'volume' | 'count';
export type UnitId =
  | 'g' | 'kg' | 'oz' | 'lb'
  | 'ml' | 'l' | 'tsp' | 'tbsp' | 'cup'
  | 'unit' | 'dozen';

export interface Unit {
  id: UnitId;
  dimension: Dimension;
  /** How many base units (g, ml, unit) one of this unit holds. */
  factor: number;
  short: string;
  label: string;
}

export const UNITS: readonly Unit[] = [
  { id: 'g', dimension: 'mass', factor: 1, short: 'g', label: 'Gramos' },
  { id: 'kg', dimension: 'mass', factor: 1000, short: 'kg', label: 'Kilos' },
  { id: 'oz', dimension: 'mass', factor: 28.349523125, short: 'oz', label: 'Onzas' },
  { id: 'lb', dimension: 'mass', factor: 453.59237, short: 'lb', label: 'Libras' },
  { id: 'ml', dimension: 'volume', factor: 1, short: 'ml', label: 'Mililitros' },
  { id: 'l', dimension: 'volume', factor: 1000, short: 'l', label: 'Litros' },
  { id: 'tsp', dimension: 'volume', factor: 5, short: 'cdta', label: 'Cucharaditas' },
  { id: 'tbsp', dimension: 'volume', factor: 15, short: 'cda', label: 'Cucharadas' },
  { id: 'cup', dimension: 'volume', factor: 240, short: 'taza', label: 'Tazas' },
  { id: 'unit', dimension: 'count', factor: 1, short: 'u', label: 'Unidades' },
  { id: 'dozen', dimension: 'count', factor: 12, short: 'doc', label: 'Docenas' },
];

const byId = new Map(UNITS.map((unit) => [unit.id, unit]));

export function isUnitId(value: unknown): value is UnitId {
  return typeof value === 'string' && byId.has(value as UnitId);
}

export function getUnit(id: UnitId): Unit {
  const unit = byId.get(id);
  if (!unit) throw new Error(`Unknown unit: ${id}`);
  return unit;
}

export function dimensionOf(id: UnitId): Dimension {
  return getUnit(id).dimension;
}

export function unitsLike(id: UnitId): Unit[] {
  const dimension = dimensionOf(id);
  return UNITS.filter((unit) => unit.dimension === dimension);
}

export function areCompatible(a: UnitId, b: UnitId): boolean {
  return dimensionOf(a) === dimensionOf(b);
}

export function toBase(quantity: number, unit: UnitId): number {
  return quantity * getUnit(unit).factor;
}

/** The unit people compare prices in: kilo, litre or single unit. */
export function referenceUnit(dimension: Dimension): Unit {
  return getUnit(dimension === 'mass' ? 'kg' : dimension === 'volume' ? 'l' : 'unit');
}
