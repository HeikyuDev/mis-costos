import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { unitCost } from '@/domain/costing';
import { formatQuantity } from '@/domain/numbers';
import { filterIngredients, type IngredientSort } from '@/domain/search';
import { INGREDIENT_KINDS, type IngredientKind } from '@/domain/types';
import { dimensionOf, getUnit, referenceUnit } from '@/domain/units';
import { useStore } from '@/state/store';
import { Button, Card, Chip, ChipStrip, EmptyState, IconButton, SearchField, Tap, Txt } from '@/ui/components';
import { INGREDIENT_SORTS, KINDS, plural } from '@/ui/labels';
import { Sheet, SheetRow } from '@/ui/overlay';
import { FloatingAction, TabHeader, listContent } from '@/ui/screen';
import { space } from '@/ui/theme';

export default function IngredientsScreen() {
  const { library, money, unitMoney } = useStore();
  const { ingredients } = library;
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<IngredientKind | null>(null);
  const [sort, setSort] = useState<IngredientSort>('name');
  const [sorting, setSorting] = useState(false);
  const shown = filterIngredients(ingredients, { query, kind, sort });
  const create = () => router.push('/ingredient/edit');

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={shown}
        keyExtractor={(entry) => entry.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={listContent}
        ListHeaderComponent={
          <View style={{ gap: space.s }}>
            <TabHeader
              title="Ingredientes"
              action={ingredients.length > 1 && (
                <IconButton icon="sort" label={`Ordenar. Actual: ${INGREDIENT_SORTS[sort]}`} onPress={() => setSorting(true)} />
              )}
            />
            {ingredients.length > 0 && (
              <>
                <SearchField label="Buscar por nombre o nota" value={query} onChangeText={setQuery} />
                <ChipStrip>
                  {INGREDIENT_KINDS.map((entry) => (
                    <Chip key={entry} label={KINDS[entry].many} icon={KINDS[entry].icon} selected={kind === entry} onPress={() => setKind(kind === entry ? null : entry)} />
                  ))}
                </ChipStrip>
                <Txt variant="small" tone="textMuted">{`${plural(shown.length, 'resultado', 'resultados')} · ${INGREDIENT_SORTS[sort]}`}</Txt>
              </>
            )}
          </View>
        }
        ListEmptyComponent={
          ingredients.length ? (
            <EmptyState icon="magnify" title="Sin resultados" body="Nada coincide con la búsqueda y los filtros.">
              <Button kind="secondary" label="Quitar filtros" onPress={() => { setQuery(''); setKind(null); }} />
            </EmptyState>
          ) : (
            <EmptyState icon="basket-outline" title="Todavía no hay ingredientes" body="Registre lo que compra con su precio. Al cambiar un precio, todas las recetas que lo usan se actualizan solas.">
              <Button icon="plus" label="Agregar ingrediente" onPress={create} />
            </EmptyState>
          )
        }
        renderItem={({ item }) => {
          const reference = referenceUnit(dimensionOf(item.unit));
          return (
            <Card style={{ padding: 0 }}>
              <Tap
                onPress={() => router.push({ pathname: '/ingredient/edit', params: { id: item.id } })}
                style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l, paddingVertical: space.m }}>
                <View style={{ flex: 1 }}>
                  <Txt variant="strong" numberOfLines={2}>{item.name}</Txt>
                  <Txt variant="small" tone="textMuted" numberOfLines={1}>
                    {`${unitMoney(unitCost(item) * reference.factor)} por ${reference.short}${item.note ? ` · ${item.note}` : ''}`}
                  </Txt>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Txt variant="strong" numeric>{money(item.price)}</Txt>
                  <Txt variant="small" tone="textMuted">{`${formatQuantity(item.quantity)} ${getUnit(item.unit).short}`}</Txt>
                </View>
              </Tap>
            </Card>
          );
        }}
      />
      {ingredients.length > 0 && (
        <FloatingAction>
          <Button icon="plus" label="Nuevo ingrediente" onPress={create} />
        </FloatingAction>
      )}
      <Sheet visible={sorting} onClose={() => setSorting(false)} title="Ordenar por">
        {(Object.keys(INGREDIENT_SORTS) as IngredientSort[]).map((key) => (
          <SheetRow key={key} label={INGREDIENT_SORTS[key]} selected={key === sort} onPress={() => { setSort(key); setSorting(false); }} />
        ))}
      </Sheet>
    </View>
  );
}
