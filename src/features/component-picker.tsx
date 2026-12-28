import { randomUUID } from 'expo-crypto';
import { useEffect, useState } from 'react';
import { BackHandler, FlatList, Keyboard, KeyboardAvoidingView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ItemDraft } from '@/domain/drafts';
import { formatQuantity } from '@/domain/numbers';
import { compareNames, filterIngredients, matches } from '@/domain/search';
import { INGREDIENT_KINDS, type Ingredient, type IngredientKind, type Recipe } from '@/domain/types';
import { dimensionOf, getUnit, type UnitId } from '@/domain/units';
import { useStore } from '@/state/store';
import { Button, Chip, ChipStrip, Divider, EmptyState, IconButton, SearchField, Tap, Txt } from '@/ui/components';
import { KINDS } from '@/ui/labels';
import { useDialogs } from '@/ui/overlay';
import { space } from '@/ui/theme';
import { usePalette } from '@/ui/theme-context';
import { IngredientForm } from './ingredient-form';

type Filter = IngredientKind | 'recipe' | null;
type Option = { type: 'ingredient'; ingredient: Ingredient } | { type: 'recipe'; recipe: Recipe };

/** People buy by the kilo but measure in grams. */
function usualUnit(unit: UnitId): UnitId {
  const dimension = dimensionOf(unit);
  return dimension === 'mass' ? 'g' : dimension === 'volume' ? 'ml' : 'unit';
}

function toItem(option: Option): ItemDraft {
  return option.type === 'ingredient'
    ? { id: randomUUID(), type: 'ingredient', ingredientId: option.ingredient.id, quantity: '', unit: usualUnit(option.ingredient.unit) }
    : { id: randomUUID(), type: 'recipe', recipeId: option.recipe.id, portions: '1' };
}

interface Props {
  /** Recipes that can be added without creating a cycle. */
  recipes: readonly Recipe[];
  onClose(): void;
  onPick(item: ItemDraft): void;
}

/**
 * Covers the recipe editor. It is part of the screen and not a Modal, because
 * on Android a Modal is not told about the keyboard and its buttons end up
 * behind it.
 */
export function ComponentPicker({ recipes, onClose, onPick }: Props) {
  const dialogs = useDialogs();
  const [creating, setCreating] = useState(false);
  const [edited, setEdited] = useState(false);

  function setForm(open: boolean) {
    // A view that appears with the keyboard already open does not make room for it.
    Keyboard.dismiss();
    setCreating(open);
    setEdited(false);
  }

  /** Header button and Android back: from the form to the list, and from the list out. */
  async function back() {
    if (!creating) return onClose();
    if (edited) {
      const discard = await dialogs.ask({
        title: '¿Descartar el ingrediente?', message: 'Lo que escribió no se guardó.', cancel: 'Seguir editando', confirm: 'Descartar', danger: true,
      });
      if (!discard) return;
    }
    setForm(false);
  }

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      void back();
      return true;
    });
    return () => subscription.remove();
  });

  return (
    <View accessibilityViewIsModal style={{ position: 'absolute', inset: 0 }}>
      <Content
        recipes={recipes}
        creating={creating}
        onCreate={() => setForm(true)}
        onEdited={setEdited}
        onBack={() => void back()}
        onPick={onPick}
      />
    </View>
  );
}

function Content({ recipes, creating, onCreate, onEdited, onBack, onPick }: {
  recipes: readonly Recipe[];
  creating: boolean;
  onCreate(): void;
  onEdited(edited: boolean): void;
  onBack(): void;
  onPick(item: ItemDraft): void;
}) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const { library, money, price } = useStore();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>(null);

  const options: Option[] = [
    ...(filter === 'recipe' ? [] : filterIngredients(library.ingredients, { query, kind: filter, sort: 'name' }))
      .map((ingredient): Option => ({ type: 'ingredient', ingredient })),
    ...(filter && filter !== 'recipe' ? [] : recipes.filter((entry) => matches(query, entry.name, entry.category)))
      .slice()
      .sort((a, b) => compareNames(a.name, b.name))
      .map((recipe): Option => ({ type: 'recipe', recipe })),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: palette.background, paddingTop: insets.top }}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xs }}>
        <IconButton
          icon={creating ? 'arrow-left' : 'close'}
          label={creating ? 'Volver a la lista' : 'Cerrar'}
          onPress={onBack}
        />
        <Txt variant="title" accessibilityRole="header">{creating ? 'Nuevo ingrediente' : 'Agregar componente'}</Txt>
      </View>
      {creating ? (
        // The form expects to start right below a header, as it does in its own screen.
        <View style={{ flex: 1 }}>
          <IngredientForm
            initialName={query.trim()}
            onDirty={onEdited}
            onSaved={(id, unit) => onPick({ id: randomUUID(), type: 'ingredient', ingredientId: id, quantity: '', unit: usualUnit(unit) })}
          />
        </View>
      ) : (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: space.l, gap: space.s }}>
            <SearchField label="Buscar ingrediente o receta" value={query} onChangeText={setQuery} />
            <ChipStrip>
              {INGREDIENT_KINDS.map((kind) => (
                <Chip key={kind} label={KINDS[kind].many} selected={filter === kind} onPress={() => setFilter(filter === kind ? null : kind)} />
              ))}
              {recipes.length > 0 && <Chip label="Recetas" selected={filter === 'recipe'} onPress={() => setFilter(filter === 'recipe' ? null : 'recipe')} />}
            </ChipStrip>
          </View>
          <FlatList
            style={{ flex: 1 }}
            data={options}
            keyExtractor={(option) => (option.type === 'ingredient' ? option.ingredient.id : option.recipe.id)}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: space.l, paddingBottom: space.xl }}
            ItemSeparatorComponent={Divider}
            ListEmptyComponent={
              <EmptyState
                icon="basket-outline"
                title={query ? `Sin resultados para «${query}»` : 'Todavía no hay ingredientes'}
                body="Puede crearlo ahora sin salir de la receta."
              />
            }
            renderItem={({ item: option }) => {
              const isIngredient = option.type === 'ingredient';
              const name = isIngredient ? option.ingredient.name : option.recipe.name;
              const detail = isIngredient
                ? `${money(option.ingredient.price)} · ${formatQuantity(option.ingredient.quantity)} ${getUnit(option.ingredient.unit).short}`
                : `Receta · costo por porción ${money(price(option.recipe).portionCost)}`;
              return (
                <Tap onPress={() => onPick(toItem(option))} style={{ minHeight: 60, justifyContent: 'center', paddingVertical: space.s }}>
                  <Txt variant="strong">{name}</Txt>
                  <Txt variant="small" tone="textMuted">{detail}</Txt>
                </Tap>
              );
            }}
          />
          <View style={{ padding: space.l, paddingBottom: insets.bottom + space.m, borderTopWidth: 1, borderColor: palette.border, backgroundColor: palette.surface }}>
            <Button icon="plus" label={query.trim() ? `Crear «${query.trim()}»` : 'Crear ingrediente'} onPress={onCreate} />
          </View>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}
