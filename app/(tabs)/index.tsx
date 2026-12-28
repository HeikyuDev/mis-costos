import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { categoriesOf, filterRecipes, fold, type RecipeSort } from '@/domain/search';
import { useStore } from '@/state/store';
import { Button, Card, Chip, ChipStrip, EmptyState, IconButton, SearchField, Tap, Txt } from '@/ui/components';
import { RECIPE_SORTS, plural } from '@/ui/labels';
import { Sheet, SheetRow, useDialogs } from '@/ui/overlay';
import { Thumbnail } from '@/ui/photo';
import { FloatingAction, TabHeader, listContent } from '@/ui/screen';
import { space } from '@/ui/theme';

export default function RecipesScreen() {
  const store = useStore();
  const { recipes, ingredients } = store.library;
  const dialogs = useDialogs();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sort, setSort] = useState<RecipeSort>('name');
  const [sorting, setSorting] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);

  const categories = useMemo(() => categoriesOf(recipes), [recipes]);
  // The chosen category disappears when its last recipe does.
  const activeCategory = category && categories.some((entry) => fold(entry) === fold(category)) ? category : null;
  const priced = useMemo(
    () => recipes.map((recipe) => {
      const { portionCost, portionPrice } = store.price(recipe);
      return { recipe, portionCost, portionPrice };
    }),
    [recipes, store],
  );
  const shown = filterRecipes(priced, { query, category: activeCategory, favoritesOnly, sort });

  async function addSample() {
    setLoadingSample(true);
    try {
      await store.loadSample();
    } catch {
      await dialogs.tell('No se agregaron los ejemplos', 'Pruebe de nuevo.');
    } finally {
      setLoadingSample(false);
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={shown}
        keyExtractor={(entry) => entry.recipe.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={listContent}
        ListHeaderComponent={
          <View style={{ gap: space.s }}>
            <TabHeader
              title="Recetas"
              action={recipes.length > 1 && (
                <IconButton icon="sort" label={`Ordenar. Actual: ${RECIPE_SORTS[sort]}`} onPress={() => setSorting(true)} />
              )}
            />
            {recipes.length > 0 && (
              <>
                <SearchField label="Buscar receta o categoría" value={query} onChangeText={setQuery} />
                <ChipStrip>
                  <Chip label="Favoritas" icon={favoritesOnly ? 'star' : 'star-outline'} selected={favoritesOnly} onPress={() => setFavoritesOnly(!favoritesOnly)} />
                  {categories.map((entry) => (
                    <Chip key={entry} label={entry} selected={entry === activeCategory} onPress={() => setCategory(entry === activeCategory ? null : entry)} />
                  ))}
                </ChipStrip>
                <Txt variant="small" tone="textMuted">{`${plural(shown.length, 'receta', 'recetas')} · Precio y costo por porción`}</Txt>
              </>
            )}
          </View>
        }
        ListEmptyComponent={
          recipes.length ? (
            <EmptyState icon="magnify" title="Sin resultados" body="Ninguna receta coincide con la búsqueda y los filtros.">
              <Button kind="secondary" label="Quitar filtros" onPress={() => { setQuery(''); setCategory(null); setFavoritesOnly(false); }} />
            </EmptyState>
          ) : (
            <EmptyState icon="notebook-outline" title="Calcule su primera receta" body="Agregue los ingredientes con su precio de compra y la aplicación le dirá cuánto cuesta y a cuánto vender cada porción.">
              <Button icon="plus" label="Crear receta" onPress={() => router.push('/recipe/edit')} />
              {/* Loading the examples replaces the library, so it is only offered when there is nothing to lose. */}
              {ingredients.length === 0 && (
                <Button kind="plain" label="Ver con datos de ejemplo" busy={loadingSample} onPress={addSample} />
              )}
            </EmptyState>
          )
        }
        renderItem={({ item: { recipe, portionCost, portionPrice } }) => (
          <Card style={{ padding: 0, flexDirection: 'row', alignItems: 'center' }}>
            <Tap
              onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: recipe.id } })}
              accessibilityLabel={`${recipe.name}. Precio por porción ${store.money(portionPrice)}. Costo ${store.money(portionCost)}`}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m }}>
              <Thumbnail photo={recipe.photo} />
              <View style={{ flex: 1 }}>
                <Txt variant="strong" numberOfLines={2}>{recipe.name}</Txt>
                {recipe.category ? <Txt variant="small" tone="textMuted" numberOfLines={1}>{recipe.category}</Txt> : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.s }}>
                  <Txt variant="strong" tone="primary" numeric>{store.money(portionPrice)}</Txt>
                  <Txt variant="small" tone="textMuted" numeric>{`Costo ${store.money(portionCost)}`}</Txt>
                </View>
              </View>
            </Tap>
            <IconButton
              icon={recipe.favorite ? 'star' : 'star-outline'}
              tone={recipe.favorite ? 'primary' : 'textMuted'}
              label={recipe.favorite ? `Quitar ${recipe.name} de favoritas` : `Marcar ${recipe.name} como favorita`}
              onPress={() => void store.setFavorite(recipe.id, !recipe.favorite).catch(() => dialogs.tell('No se guardó el cambio', 'Pruebe de nuevo.'))}
            />
          </Card>
        )}
      />
      {recipes.length > 0 && (
        <FloatingAction>
          <Button icon="plus" label="Nueva receta" onPress={() => router.push('/recipe/edit')} />
        </FloatingAction>
      )}
      <Sheet visible={sorting} onClose={() => setSorting(false)} title="Ordenar por">
        {(Object.keys(RECIPE_SORTS) as RecipeSort[]).map((key) => (
          <SheetRow key={key} label={RECIPE_SORTS[key]} selected={key === sort} onPress={() => { setSort(key); setSorting(false); }} />
        ))}
      </Sheet>
    </View>
  );
}
