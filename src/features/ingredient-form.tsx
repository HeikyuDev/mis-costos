import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { RuleError } from '@/data/repository';
import { unitCost } from '@/domain/costing';
import {
  LIMITS, emptyIngredientDraft, ingredientToDraft, validateIngredient, type Errors, type IngredientDraft,
} from '@/domain/drafts';
import { INGREDIENT_KINDS, type Ingredient } from '@/domain/types';
import { UNITS, dimensionOf, referenceUnit, unitsLike, type UnitId } from '@/domain/units';
import { OneAtATime } from '@/state/one-at-a-time';
import { useStore } from '@/state/store';
import { Button, Card, Field, Line, NumberField, Segmented } from '@/ui/components';
import { KINDS } from '@/ui/labels';
import { useDialogs } from '@/ui/overlay';
import { Page } from '@/ui/screen';
import { space } from '@/ui/theme';
import { PinnedBar } from './pinned-bar';
import { UnitField } from './unit-field';

export function IngredientForm({ ingredient, initialName, usedInRecipes = false, onDirty, onSaved, children }: {
  ingredient?: Ingredient;
  initialName?: string;
  usedInRecipes?: boolean;
  onDirty?(dirty: boolean): void;
  onSaved(id: string, unit: UnitId): void;
  children?: ReactNode;
}) {
  const store = useStore();
  const dialogs = useDialogs();
  const [draft, setDraft] = useState(() => (ingredient ? ingredientToDraft(ingredient) : emptyIngredientDraft(initialName)));
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [saveGate] = useState(() => new OneAtATime());

  function update(change: Partial<IngredientDraft>) {
    setDraft((current) => ({ ...current, ...change }));
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in change))));
    onDirty?.(true);
  }

  async function save() {
    const result = validateIngredient(draft);
    if (!result.ok) return setErrors(result.errors);
    setSaving(true);
    try {
      onSaved(await store.saveIngredient(result.value, ingredient?.id), result.value.unit);
    } catch (error) {
      setSaving(false);
      await dialogs.tell('No se guardó', error instanceof RuleError ? error.message : 'Pruebe de nuevo. Sus datos siguen en pantalla.');
    }
  }

  const preview = validateIngredient({ ...draft, name: 'x' });
  const reference = referenceUnit(dimensionOf(draft.unit));

  return (
    <Page footer={<PinnedBar><Button label="Guardar ingrediente" icon="check" busy={saving} onPress={() => void saveGate.run(save)} /></PinnedBar>}>
      <View style={{ gap: space.l }}>
        <Field label="Nombre" value={draft.name} onChangeText={(name) => update({ name })} error={errors.name} maxLength={LIMITS.name} autoFocus={!ingredient && !initialName} placeholder="Harina de trigo" />
        <Segmented
          label="Tipo"
          value={draft.kind}
          onChange={(kind) => update({ kind })}
          options={INGREDIENT_KINDS.map((value) => ({ value, label: KINDS[value].one }))}
        />
      </View>
      <View style={{ gap: space.l }}>
        <NumberField label="Precio de compra" prefix={store.settings.currencySymbol} value={draft.price} onChangeText={(price) => update({ price })} error={errors.price} />
        <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'flex-start' }}>
          <NumberField label="Cantidad que trae" containerStyle={{ flex: 1 }} value={draft.quantity} onChangeText={(quantity) => update({ quantity })} error={errors.quantity} />
          <UnitField
            label="Unidad"
            value={draft.unit}
            // Recipes measure it in this dimension, so only equivalent units stay available.
            options={usedInRecipes ? unitsLike(draft.unit) : UNITS}
            onChange={(unit) => update({ unit })}
          />
        </View>
        <NumberField label="Merma (opcional)" suffix="%" value={draft.wastePct} onChangeText={(wastePct) => update({ wastePct })} error={errors.wastePct} hint="Parte que se pierde al pelar, limpiar o recortar." />
        <Field label="Marca o nota (opcional)" value={draft.note} onChangeText={(note) => update({ note })} maxLength={LIMITS.note} />
      </View>
      <Card>
        <Line
          strong
          label={`Costo por ${reference.short}`}
          value={preview.ok ? store.unitMoney(unitCost(preview.value) * reference.factor) : '—'}
        />
      </Card>
      {children}
    </Page>
  );
}
