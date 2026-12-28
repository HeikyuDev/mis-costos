import { useState } from 'react';
import { View } from 'react-native';
import { getUnit, type Unit, type UnitId } from '@/domain/units';
import { Icon, Tap, Txt } from '@/ui/components';
import { Sheet, SheetRow } from '@/ui/overlay';
import { MIN_TARGET, radius, space } from '@/ui/theme';
import { usePalette } from '@/ui/theme-context';

export function UnitField({ label, hideLabel, value, options, onChange, width = 104 }: {
  label: string;
  hideLabel?: boolean;
  value: UnitId;
  options: readonly Unit[];
  onChange(unit: UnitId): void;
  width?: number;
}) {
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  const unit = getUnit(value);
  return (
    <View style={{ gap: space.xs, width }}>
      {!hideLabel && <Txt variant="label" tone="textMuted">{label}</Txt>}
      <Tap
        onPress={() => setOpen(true)}
        accessibilityLabel={`${label}: ${unit.label}`}
        style={{
          minHeight: MIN_TARGET, borderRadius: radius.s, borderWidth: 1, borderColor: palette.fieldBorder, backgroundColor: palette.surface,
          flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: space.m, paddingRight: space.s,
        }}>
        <Txt>{unit.short}</Txt>
        <Icon name="chevron-down" size={20} tone="textMuted" />
      </Tap>
      <Sheet visible={open} onClose={() => setOpen(false)} title={label}>
        {options.map((option) => (
          <SheetRow key={option.id} label={option.label} detail={option.short} selected={option.id === value} onPress={() => { onChange(option.id); setOpen(false); }} />
        ))}
      </Sheet>
    </View>
  );
}
