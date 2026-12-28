import { randomUUID } from 'expo-crypto';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Keyboard, View } from 'react-native';
import { deleteDraftFile, writeDraftFile } from '@/data/draft-file';
import { RuleError } from '@/data/repository';
import { LIMITS, validateRecipe, type ItemDraft, type RecipeDraft } from '@/domain/drafts';
import { formatPercent } from '@/domain/numbers';
import { serializeDraft } from '@/domain/saved-draft';
import { categoriesOf, fold } from '@/domain/search';
import { ComponentPicker } from '@/features/component-picker';
import { PhotoField, usePhotoPicker } from '@/features/photo-field';
import { PinnedBar } from '@/features/pinned-bar';
import {
  addExtra, addItem, availableRecipes, edit, openForm, preview, removeExtra, removeItem, updateExtra, updateItem,
} from '@/features/recipe-form';
import { ComponentRow, ExtraCostRow } from '@/features/recipe-rows';
import { useUnsavedGuard } from '@/features/unsaved-guard';
import { OneAtATime } from '@/state/one-at-a-time';
import { recoveredDraft } from '@/state/recovered';
import { useStore } from '@/state/store';
import { Button, Chip, ChipStrip, Field, NumberField, Section, Txt } from '@/ui/components';
import { useDialogs } from '@/ui/overlay';
import { Page } from '@/ui/screen';
import { space } from '@/ui/theme';

const PROFIT_SHORTCUTS = ['30', '50', '100', '150', '200'];

function forgetDraftFile() {
  try {
    deleteDraftFile();
  } catch (error) {
    // At worst the draft is offered again at the next start.
    console.warn('Could not delete the saved draft', error);
  }
}

export default function RecipeEditor() {
  const { id, recovered } = useLocalSearchParams<{ id?: string; recovered?: string }>();
  const store = useStore();
  const { library, money, settings } = store;
  const dialogs = useDialogs();
  const [recovery] = useState(() => (recovered ? recoveredDraft() : null));
  const [form, setForm] = useState(() => openForm(library, id, randomUUID, recovery?.saved));
  const [saving, setSaving] = useState(false);
  const [saveGate] = useState(() => new OneAtATime());
  const [picking, setPicking] = useState(false);
  const [newItem, setNewItem] = useState<string | null>(null);
  const leave = useUnsavedGuard(form.dirty, forgetDraftFile);
  const { recipeId, isNew, draft, errors } = form;

  const { cost, pricing, hasPortions } = preview(form, library, settings.roundTo);
  const portionPrice = hasPortions ? money(pricing.portionPrice) : '—';
  const available = useMemo(() => availableRecipes(library.recipes, recipeId), [library.recipes, recipeId]);
  const categories = useMemo(() => categoriesOf(library.recipes), [library.recipes]);
  const update = (change: Partial<RecipeDraft>) => setForm((current) => edit(current, change));

  const picker = usePhotoPicker({
    beforeOpen() {
      try {
        writeDraftFile(serializeDraft({ recipeId, isNew, draft }));
      } catch (error) {
        // Taking the photo still works; only the safety net is missing.
        console.warn('Could not save the draft', error);
      }
    },
    afterReturn: forgetDraftFile,
    onPhoto: (photo) => update({ photo }),
  });

  useEffect(() => {
    if (recovery?.photo) void picker.attach(recovery.photo);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when a recovered recipe opens
  }, []);

  function openPicker() {
    // Otherwise the field behind the picker would keep the focus and the keyboard.
    Keyboard.dismiss();
    setPicking(true);
  }

  function pickItem(item: ItemDraft) {
    setPicking(false);
    setNewItem(item.id);
    setForm((current) => addItem(current, item));
  }

  async function clearAll() {
    const confirmed = await dialogs.ask({
      title: '¿Vaciar la receta?', message: 'Se quitan todos los componentes y costos adicionales. El cambio se aplica al guardar.', confirm: 'Vaciar', danger: true,
    });
    if (confirmed) update({ items: [], extras: [] });
  }

  async function save() {
    const result = validateRecipe(draft, library.ingredients);
    if (!result.ok) {
      setForm((current) => ({ ...current, errors: result.errors }));
      return dialogs.tell('Faltan datos', 'Revise los campos marcados en rojo.');
    }
    setSaving(true);
    try {
      const saved = await store.saveRecipe(result.value, isNew ? undefined : recipeId);
      forgetDraftFile();
      leave(() => (isNew ? router.replace({ pathname: '/recipe/[id]', params: { id: saved } }) : router.back()));
    } catch (error) {
      setSaving(false);
      await dialogs.tell('No se guardó', error instanceof RuleError ? error.message : 'Pruebe de nuevo. Sus datos siguen en pantalla.');
    }
  }

  return (
    <View style={{ flex: 1 }}>
      {/* The picker covers the screen and draws its own header. */}
      <Stack.Screen options={{ title: isNew ? 'Nueva receta' : 'Editar receta', headerShown: !picking, gestureEnabled: !picking }} />
      <View style={{ flex: 1 }} aria-hidden={picking} importantForAccessibility={picking ? 'no-hide-descendants' : 'auto'}>
        <Page
          footer={
            <PinnedBar>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.l }}>
                <View style={{ flex: 1 }} accessible accessibilityLabel={`Precio por porción ${hasPortions ? portionPrice : 'sin calcular'}. Costo total ${money(pricing.cost)}`}>
                  <Txt variant="small" tone="textMuted">Precio por porción</Txt>
                  <Txt variant="title" tone="primary" numeric numberOfLines={1} adjustsFontSizeToFit>{portionPrice}</Txt>
                  <Txt variant="small" tone="textMuted" numeric numberOfLines={1}>{`Costo total ${money(pricing.cost)}`}</Txt>
                </View>
                <Button label="Guardar" icon="check" busy={saving} disabled={picker.busy} onPress={() => void saveGate.run(save)} />
              </View>
            </PinnedBar>
          }>
          <View style={{ gap: space.l }}>
            <Field label="Nombre" placeholder="Tarta de limón" value={draft.name} onChangeText={(name) => update({ name })} error={errors.name} maxLength={LIMITS.name} />
            <View style={{ gap: space.s }}>
              <Field label="Categoría (opcional)" placeholder="Postres" value={draft.category} onChangeText={(category) => update({ category })} maxLength={40} />
              {categories.length > 0 && (
                <ChipStrip>
                  {categories.map((entry) => (
                    <Chip key={entry} label={entry} selected={fold(entry) === fold(draft.category)} onPress={() => update({ category: entry })} />
                  ))}
                </ChipStrip>
              )}
            </View>
            <PhotoField photo={draft.photo} picker={picker} onRemove={() => update({ photo: null })} />
          </View>

          <Section
            title="Componentes"
            action={draft.items.length + draft.extras.length > 0 && <Button kind="plain" label="Vaciar" onPress={clearAll} />}>
            {draft.items.map((item, index) => {
              const ingredient = item.type === 'ingredient' ? library.ingredients.find((entry) => entry.id === item.ingredientId) : undefined;
              const recipe = item.type === 'recipe' ? library.recipes.find((entry) => entry.id === item.recipeId) : undefined;
              return (
                <ComponentRow
                  key={item.id}
                  item={item}
                  name={ingredient?.name ?? recipe?.name ?? 'Sin datos'}
                  ingredient={ingredient}
                  cost={money(cost.items[index]?.cost ?? 0)}
                  error={errors[`item:${item.id}`]}
                  autoFocus={item.id === newItem}
                  onChange={(next) => setForm((current) => updateItem(current, next))}
                  onRemove={() => setForm((current) => removeItem(current, item.id))}
                />
              );
            })}
            <Button kind="secondary" icon="plus" label="Agregar componente" onPress={() => openPicker()} />
          </Section>

          <Section title="Costos adicionales" hint="Mano de obra, gas, envío… por receta completa.">
            {draft.extras.map((extra) => (
              <ExtraCostRow
                key={extra.id}
                extra={extra}
                currency={settings.currencySymbol}
                error={errors[`extra:${extra.id}`]}
                onChange={(next) => setForm((current) => updateExtra(current, next))}
                onRemove={() => setForm((current) => removeExtra(current, extra.id))}
              />
            ))}
            <Button kind="secondary" icon="plus" label="Agregar costo" onPress={() => { const key = randomUUID(); setForm((current) => addExtra(current, key)); }} />
          </Section>

          <Section title="Porciones y ganancia">
            <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'flex-start' }}>
              <NumberField label="Porciones que rinde" containerStyle={{ flex: 1 }} value={draft.portions} onChangeText={(portions) => update({ portions })} error={errors.portions} />
              <NumberField label="Ganancia sobre costo" suffix="%" containerStyle={{ flex: 1 }} value={draft.profitPct} onChangeText={(profitPct) => update({ profitPct })} error={errors.profitPct} />
            </View>
            <ChipStrip>
              {PROFIT_SHORTCUTS.map((value) => (
                <Chip key={value} label={`${value} %`} selected={draft.profitPct === value} onPress={() => update({ profitPct: value })} />
              ))}
            </ChipStrip>
            <Txt variant="small" tone="textMuted">
              {`Ganancia de ${money(pricing.profit)}: equivale a un margen de ${formatPercent(pricing.marginPct)} sobre la venta.`}
            </Txt>
          </Section>

          <Field
            label="Preparación (opcional)"
            value={draft.preparation}
            onChangeText={(preparation) => update({ preparation })}
            maxLength={LIMITS.preparation}
            multiline
            textAlignVertical="top"
            style={{ minHeight: 120 }}
          />
        </Page>
      </View>
      {picking && <ComponentPicker recipes={available} onClose={() => setPicking(false)} onPick={pickItem} />}
    </View>
  );
}
