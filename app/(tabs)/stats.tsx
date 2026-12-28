import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { formatPercent } from '@/domain/numbers';
import { computeStats } from '@/domain/stats';
import { dimensionOf, referenceUnit } from '@/domain/units';
import { useStore } from '@/state/store';
import { BarList, LineChart } from '@/ui/charts';
import { Button, Card, Chip, ChipStrip, EmptyState, Line, Section, Txt } from '@/ui/components';
import { plural } from '@/ui/labels';
import { Page, TabHeader } from '@/ui/screen';
import { space } from '@/ui/theme';

const TOP = 5;

function shortDate(at: number): string {
  const date = new Date(at);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()}`;
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <Card style={{ flex: 1, minWidth: 140 }}>
      <Txt variant="small" tone="textMuted">{label}</Txt>
      <Txt variant="title" numeric numberOfLines={1} adjustsFontSizeToFit>{value}</Txt>
    </Card>
  );
}

export default function StatsScreen() {
  const { library, settings, money, unitMoney } = useStore();
  const stats = useMemo(() => computeStats(library, settings.roundTo), [library, settings.roundTo]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [allRecipes, setAllRecipes] = useState(false);
  const series = stats.series.find((entry) => entry.ingredient.id === chosen) ?? stats.series[0];

  if (!stats.recipes.length && !stats.series.length) {
    return (
      <Page tab>
        <TabHeader title="Estadísticas" />
        <EmptyState icon="chart-box-outline" title="Aún no hay datos para comparar" body="Cuando tenga una receta con ingredientes, verá aquí qué encarece sus costos y cómo cambian los precios.">
          <Button label="Crear receta" icon="plus" onPress={() => router.push('/recipe/edit')} />
        </EmptyState>
      </Page>
    );
  }

  const recipes = allRecipes ? stats.recipes : stats.recipes.slice(0, TOP);
  return (
    <Page tab>
      <View style={{ gap: space.s }}>
        <TabHeader title="Estadísticas" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
          <Figure label="Costo medio por porción" value={money(stats.averagePortionCost)} />
          <Figure label="Margen medio sobre venta" value={formatPercent(stats.averageMarginPct)} />
        </View>
      </View>

      {stats.weights.length > 0 && (
        <Section title="Qué pesa más en el costo" hint={`Promedio entre ${plural(stats.recipes.length, 'receta', 'recetas')}`}>
          <Card style={{ gap: space.l }}>
            <BarList
              max={100}
              bars={stats.weights.slice(0, TOP).map(({ ingredient, sharePct, recipeCount }) => ({
                key: ingredient.id, label: ingredient.name, value: sharePct, text: formatPercent(sharePct),
                detail: `En ${plural(recipeCount, 'receta', 'recetas')}`,
              }))}
            />
            {stats.extrasSharePct >= 0.05 && <Line label="Costos adicionales" value={formatPercent(stats.extrasSharePct)} />}
          </Card>
        </Section>
      )}

      <Section title="Evolución de precios" hint={series ? 'Costo útil, con la merma incluida' : undefined}>
        {series ? (
          <>
            {stats.series.length > 1 && (
              <ChipStrip>
                {stats.series.map(({ ingredient }) => (
                  <Chip key={ingredient.id} label={ingredient.name} selected={ingredient.id === series.ingredient.id} onPress={() => setChosen(ingredient.id)} />
                ))}
              </ChipStrip>
            )}
            <Card>
              <LineChart
                key={series.ingredient.id}
                points={series.points}
                format={(value) => `${unitMoney(value)} por ${referenceUnit(dimensionOf(series.ingredient.unit)).short}`}
                date={shortDate}
              />
            </Card>
          </>
        ) : (
          <Card><Txt tone="textMuted">Al actualizar el precio de un ingrediente verá aquí cómo cambió.</Txt></Card>
        )}
      </Section>

      {stats.increases.length > 0 && (
        <Section title="Mayores aumentos" hint="Desde el primer precio registrado">
          <Card>
            <BarList
              bars={stats.increases.slice(0, TOP).map(({ ingredient, changePct, points }) => ({
                key: ingredient.id, label: ingredient.name, value: changePct, text: `+${formatPercent(changePct)}`,
                detail: `De ${unitMoney(points[0]!.value)} a ${unitMoney(points.at(-1)!.value)} por ${referenceUnit(dimensionOf(ingredient.unit)).short}`,
              }))}
            />
          </Card>
        </Section>
      )}

      {stats.recipes.length > 0 && (
        <Section title="Costo por porción" hint="De la receta más cara a la más económica">
          <Card style={{ gap: space.m }}>
            <BarList
              bars={recipes.map((entry) => ({
                key: entry.id, label: entry.name, value: entry.portionCost, text: money(entry.portionCost),
                detail: `Precio ${money(entry.portionPrice)} · margen ${formatPercent(entry.marginPct)}`,
              }))}
              max={stats.recipes[0]!.portionCost}
            />
            {stats.recipes.length > TOP && (
              <Button kind="plain" label={allRecipes ? 'Ver menos' : `Ver las ${stats.recipes.length} recetas`} onPress={() => setAllRecipes(!allRecipes)} />
            )}
          </Card>
        </Section>
      )}
    </Page>
  );
}
