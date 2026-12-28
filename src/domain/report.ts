import type { Pricing, RecipeCost } from './costing';
import { formatMoney, formatNumber, formatPercent, formatQuantity, type MoneyFormat } from './numbers';
import { getUnit } from './units';
import type { Ingredient, Recipe } from './types';

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

interface ReportData {
  recipe: Recipe;
  cost: RecipeCost;
  pricing: Pricing;
  ingredients: readonly Ingredient[];
  recipes: readonly Recipe[];
  money: MoneyFormat;
  photoDataUri: string | null;
  date: Date;
}

export function recipeReportHtml(data: ReportData): string {
  const { recipe, cost, pricing } = data;
  const money = (value: number) => escapeHtml(formatMoney(value, data.money));
  const ingredientById = new Map(data.ingredients.map((entry) => [entry.id, entry]));
  const recipeById = new Map(data.recipes.map((entry) => [entry.id, entry]));
  const rows = cost.items.map(({ item, cost: amount }) => {
    const name = item.type === 'ingredient' ? ingredientById.get(item.ingredientId)?.name : recipeById.get(item.recipeId)?.name;
    const quantity = item.type === 'ingredient'
      ? `${formatQuantity(item.quantity)} ${getUnit(item.unit).short}`
      : `${formatQuantity(item.portions)} porc.`;
    return `<tr><td>${escapeHtml(name ?? 'Sin datos')}</td><td class="n">${quantity}</td><td class="n">${money(amount)}</td></tr>`;
  });
  const extras = recipe.extras.map(
    (extra) => `<tr><td>${escapeHtml(extra.label)}</td><td class="n"></td><td class="n">${money(extra.amount)}</td></tr>`,
  );
  const line = (label: string, value: string, className = '') =>
    `<tr class="${className}"><td>${label}</td><td class="n">${value}</td></tr>`;
  const date = [data.date.getDate(), data.date.getMonth() + 1].map((n) => String(n).padStart(2, '0')).join('/');
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>
@page { margin: 18mm 16mm; }
body { font: 11pt/1.45 sans-serif; color: #25282a; margin: 0; }
header { display: flex; gap: 16px; align-items: center; margin-bottom: 20px; }
header img { width: 96px; height: 96px; object-fit: cover; border-radius: 8px; }
h1 { font-size: 21pt; line-height: 1.2; margin: 0; } h2 { font-size: 12pt; margin: 22px 0 6px; color: #6b3f48; }
p { margin: 4px 0; } .muted { color: #5b6064; }
table { width: 100%; border-collapse: collapse; } td, th { padding: 6px 0; border-bottom: 1px solid #dfe1e2; text-align: left; }
th { font-size: 9pt; color: #5b6064; } .n { text-align: right; font-variant-numeric: tabular-nums; }
tr { page-break-inside: avoid; } .key td { font-weight: bold; font-size: 14pt; color: #6b3f48; border: 0; }
.steps { white-space: pre-wrap; }
</style></head><body>
<header>${data.photoDataUri ? `<img src="${escapeHtml(data.photoDataUri)}">` : ''}<div><h1>${escapeHtml(recipe.name)}</h1>
<p class="muted">${recipe.category ? `${escapeHtml(recipe.category)} · ` : ''}${formatNumber(recipe.portions)} ${recipe.portions === 1 ? 'porción' : 'porciones'} · ${date}/${data.date.getFullYear()}</p></div></header>
<h2>Costos</h2><table><tr><th>Componente</th><th class="n">Cantidad</th><th class="n">Costo</th></tr>${rows.join('')}${extras.join('')}</table>
<h2>Resumen</h2><table>
${line('Costo total', money(pricing.cost))}
${line(`Ganancia (${formatPercent(pricing.markupPct)} sobre el costo)`, money(pricing.profit))}
${line('Venta total', money(pricing.total))}
${line('Precio por porción', money(pricing.portionPrice), 'key')}</table>
${recipe.preparation ? `<h2>Preparación</h2><p class="steps">${escapeHtml(recipe.preparation)}</p>` : ''}
</body></html>`;
}

/** File name without characters that Android or Windows reject. */
export function safeFileName(name: string): string {
  return name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60) || 'receta';
}
