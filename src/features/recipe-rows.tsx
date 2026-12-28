import { View } from 'react-native';
import type { ItemDraft, RecipeDraft } from '@/domain/drafts';
import type { Ingredient } from '@/domain/types';
import { unitsLike } from '@/domain/units';
import { Card, Field, IconButton, NumberField, Txt } from '@/ui/components';
import { space } from '@/ui/theme';
import { UnitField } from './unit-field';

export function ComponentRow({ item, name, ingredient, cost, error, autoFocus, onChange, onRemove }: {
  item: ItemDraft;
  name: string;
  ingredient?: Ingredient;
  cost: string;
  error?: string;
  autoFocus: boolean;
  onChange(item: ItemDraft): void;
  onRemove(): void;
}) {
  const isIngredient = item.type === 'ingredient';
  return (
    <Card style={{ paddingTop: space.xs, paddingRight: space.xs, gap: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Txt variant="strong" style={{ flex: 1 }} numberOfLines={2}>{name}</Txt>
        <IconButton icon="close" tone="textMuted" label={`Quitar ${name}`} onPress={onRemove} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s, paddingRight: space.m }}>
        <NumberField
          label={`Cantidad de ${name}`}
          hideLabel
          autoFocus={autoFocus}
          containerStyle={{ flex: 1 }}
          value={isIngredient ? item.quantity : item.portions}
          onChangeText={(text) => onChange(isIngredient ? { ...item, quantity: text } : { ...item, portions: text })}
          suffix={isIngredient ? undefined : 'porc.'}
          error={error}
        />
        {isIngredient && (
          <UnitField label={`Unidad de ${name}`} hideLabel width={88} value={item.unit} options={unitsLike(ingredient?.unit ?? item.unit)} onChange={(unit) => onChange({ ...item, unit })} />
        )}
        <View style={{ minWidth: 84, height: 48, justifyContent: 'center', alignItems: 'flex-end' }}>
          <Txt numeric numberOfLines={1}>{cost}</Txt>
        </View>
      </View>
    </Card>
  );
}

type Extra = RecipeDraft['extras'][number];

export function ExtraCostRow({ extra, currency, error, onChange, onRemove }: {
  extra: Extra;
  currency: string;
  error?: string;
  onChange(extra: Extra): void;
  onRemove(): void;
}) {
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <Field label="Concepto" hideLabel placeholder="Mano de obra" containerStyle={{ flex: 1 }} value={extra.label} onChangeText={(label) => onChange({ ...extra, label })} maxLength={40} />
        <NumberField label="Importe" hideLabel containerStyle={{ width: 128 }} prefix={currency} value={extra.amount} onChangeText={(amount) => onChange({ ...extra, amount })} />
        <IconButton icon="close" tone="textMuted" label={`Quitar ${extra.label || 'costo'}`} onPress={onRemove} />
      </View>
      {error && <Txt variant="small" tone="danger">{error}</Txt>}
    </View>
  );
}
