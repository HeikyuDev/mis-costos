import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';
import { sharePdf } from '@/data/files';
import { photoUri, readPhoto } from '@/data/photos';
import { inUseMessage, recipesUsingRecipe, type ItemProblem } from '@/domain/costing';
import { formatNumber, formatPercent, formatQuantity } from '@/domain/numbers';
import { recipeReportHtml, safeFileName } from '@/domain/report';
import { getUnit } from '@/domain/units';
import { PinnedBar } from '@/features/pinned-bar';
import { useStore } from '@/state/store';
import { Button, Card, Divider, EmptyState, IconButton, Line, Section, Txt } from '@/ui/components';
import { Sheet, SheetRow, useDialogs } from '@/ui/overlay';
import { Page } from '@/ui/screen';
import { radius, space } from '@/ui/theme';

const PROBLEMS: Record<ItemProblem, string> = {
  missing: 'Ya no existe', incompatible: 'Unidad incompatible', cycle: 'Se contiene a sí misma',
};

export default function RecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useStore();
  const { library, money, book } = store;
  const dialogs = useDialogs();
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scaled, setScaled] = useState<number | null>(null);
  const recipe = library.recipes.find((entry) => entry.id === id);

  if (!recipe) {
    return <EmptyState icon="notebook-outline" title="Receta no disponible" body="Es posible que se haya eliminado."><Button label="Volver" onPress={() => router.back()} /></EmptyState>;
  }
  const cost = book.recipe(recipe);
  const pricing = store.price(recipe);
  const portions = scaled ?? recipe.portions;
  const scale = portions / recipe.portions;
  const nameOf = (item: (typeof recipe.items)[number]) =>
    (item.type === 'ingredient'
      ? library.ingredients.find((entry) => entry.id === item.ingredientId)
      : library.recipes.find((entry) => entry.id === item.recipeId))?.name ?? 'Sin datos';

  async function share() {
    setMenu(false);
    if (!recipe || busy) return;
    setBusy(true);
    try {
      const photo = recipe.photo && (await readPhoto(recipe.photo));
      await sharePdf(safeFileName(recipe.name), recipeReportHtml({
        recipe, cost, pricing, ingredients: library.ingredients, recipes: library.recipes, money: store.moneyFormat,
        photoDataUri: photo ? `data:image/jpeg;base64,${photo}` : null, date: new Date(),
      }));
    } catch (error) {
      console.error(error);
      await dialogs.tell('No se generó el PDF', 'Pruebe de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  async function duplicate() {
    setMenu(false);
    try {
      router.replace({ pathname: '/recipe/[id]', params: { id: await store.duplicateRecipe(recipe!) } });
    } catch {
      await dialogs.tell('No se duplicó la receta', 'Pruebe de nuevo.');
    }
  }

  async function remove() {
    setMenu(false);
    const users = recipesUsingRecipe(library.recipes, recipe!.id);
    if (users.length) {
      return dialogs.tell('Está en uso', inUseMessage('recipe', users.map((entry) => entry.name)));
    }
    if (!(await dialogs.ask({ title: `¿Eliminar «${recipe!.name}»?`, message: 'Esta acción no se puede deshacer.', confirm: 'Eliminar', danger: true }))) return;
    try {
      await store.deleteRecipe(recipe!.id);
      router.back();
    } catch {
      await dialogs.tell('No se eliminó', 'Pruebe de nuevo.');
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: '',
          headerRight: () => <IconButton icon="dots-vertical" label="Más opciones" onPress={() => setMenu(true)} />,
        }}
      />
      <Page
        footer={
          <PinnedBar>
            <Button icon="pencil-outline" label="Editar receta" onPress={() => router.push({ pathname: '/recipe/edit', params: { id: recipe.id } })} />
          </PinnedBar>
        }>
        <View style={{ gap: space.l }}>
          {recipe.photo && (
            <Image source={photoUri(recipe.photo)} contentFit="cover" accessibilityLabel={`Foto de ${recipe.name}`} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radius.l }} />
          )}
          <View>
            <Txt variant="title" accessibilityRole="header">{recipe.name}</Txt>
            <Txt variant="small" tone="textMuted">
              {[recipe.category, `Rinde ${formatNumber(recipe.portions)} ${recipe.portions === 1 ? 'porción' : 'porciones'}`].filter(Boolean).join(' · ')}
            </Txt>
          </View>
          <Card style={{ gap: space.m }}>
            <View>
              <Txt variant="label" tone="textMuted">Precio por porción</Txt>
              <Txt variant="display" tone="primary" numeric selectable adjustsFontSizeToFit numberOfLines={1}>{money(pricing.portionPrice)}</Txt>
            </View>
            <Divider />
            <View style={{ gap: space.s }}>
              <Line label="Costo por porción" value={money(pricing.portionCost)} />
              <Line label="Costo total" value={money(pricing.cost)} />
              <Line label="Ganancia" hint={`${formatPercent(pricing.markupPct)} del costo`} value={money(pricing.profit)} />
              <Line label="Venta total" value={money(pricing.total)} strong />
            </View>
            <Txt variant="small" tone="textMuted">
              {`De cada venta, ${formatPercent(pricing.marginPct)} es ganancia.${store.settings.roundTo > 0 ? ` Precio redondeado a múltiplos de ${money(store.settings.roundTo)}.` : ''}`}
            </Txt>
          </Card>
          {cost.hasProblems && (
            <Txt tone="danger">Hay componentes que no se pudieron calcular. Edite la receta para corregirlos.</Txt>
          )}
        </View>

        <Section title="Componentes" hint={scale === 1 ? undefined : `Cantidades para ${formatNumber(portions)}. La receta no cambia.`}>
          <Card style={{ gap: space.m }}>
            {recipe.items.length > 0 && (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Txt tone="textMuted" style={{ flex: 1 }}>Ver para</Txt>
                <IconButton icon="minus" label="Menos porciones" disabled={portions <= 1} onPress={() => setScaled(Math.max(1, Math.ceil(portions) - 1))} />
                <Txt variant="strong" numeric accessibilityLiveRegion="polite" style={{ minWidth: 40, textAlign: 'center' }}>{formatNumber(portions)}</Txt>
                <IconButton icon="plus" label="Más porciones" onPress={() => setScaled(Math.floor(portions) + 1)} />
                {scale !== 1 && <IconButton icon="restore" label="Volver a las porciones de la receta" tone="primary" onPress={() => setScaled(null)} />}
              </View>
            )}
            {recipe.items.length === 0 && recipe.extras.length === 0 && <Txt tone="textMuted">Esta receta todavía no tiene componentes.</Txt>}
            {cost.items.map(({ item, cost: amount, problem }) => (
              <View key={item.id} style={{ flexDirection: 'row', gap: space.m, alignItems: 'baseline' }}>
                <View style={{ flex: 1 }}>
                  <Txt>{nameOf(item)}</Txt>
                  <Txt variant="small" tone={problem ? 'danger' : 'textMuted'}>
                    {problem ? PROBLEMS[problem] : item.type === 'ingredient'
                      ? `${formatQuantity(item.quantity * scale)} ${getUnit(item.unit).short}`
                      : `${formatQuantity(item.portions * scale)} porc. de otra receta`}
                  </Txt>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Txt numeric>{money(amount * scale)}</Txt>
                  {pricing.cost > 0 && <Txt variant="small" tone="textMuted" numeric>{formatPercent((amount / pricing.cost) * 100, 0)}</Txt>}
                </View>
              </View>
            ))}
            {recipe.extras.map((extra) => (
              <Line key={extra.id} label={extra.label} value={money(extra.amount * scale)} />
            ))}
          </Card>
        </Section>

        {recipe.preparation ? (
          <Section title="Preparación"><Card><Txt selectable>{recipe.preparation}</Txt></Card></Section>
        ) : null}
      </Page>
      <Sheet visible={menu} onClose={() => setMenu(false)} title={recipe.name}>
        <SheetRow icon="file-pdf-box" label="Compartir en PDF" onPress={share} />
        <SheetRow icon="content-copy" label="Duplicar" onPress={duplicate} />
        <SheetRow icon="trash-can-outline" label="Eliminar" danger onPress={remove} />
      </Sheet>
    </View>
  );
}
