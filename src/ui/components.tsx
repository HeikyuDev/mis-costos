import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View, type PressableProps, type StyleProp, type TextInputProps,
  type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { decimalHint, editNumber, normalizeNumber } from '@/domain/numbers';
import { MIN_TARGET, radius, space, type, type Palette } from './theme';
import { usePalette } from './theme-context';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export function Txt({ variant = 'body', tone = 'text', numeric, style, ...props }: TextProps & {
  variant?: keyof typeof type;
  tone?: keyof Palette;
  numeric?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const palette = usePalette();
  return (
    <Text
      {...props}
      style={[type[variant], { color: palette[tone] }, numeric && { fontVariant: ['tabular-nums'] }, style]}
    />
  );
}

export function Icon({ name, size = 24, tone = 'text' }: { name: IconName; size?: number; tone?: keyof Palette }) {
  // Decorative: screen readers would spell out the glyph.
  return <MaterialCommunityIcons name={name} size={size} color={usePalette()[tone]} aria-hidden importantForAccessibility="no-hide-descendants" />;
}

/** Pressable with the shared press feedback. */
export function Tap({ style, disabled, ...props }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      disabled={disabled}
      style={({ pressed }) => [style, { opacity: disabled ? 0.45 : pressed ? 0.65 : 1 }]}
    />
  );
}

type ButtonKind = 'primary' | 'secondary' | 'plain' | 'danger';

export function Button({ label, icon, kind = 'primary', busy, disabled, style, ...props }: Omit<PressableProps, 'style'> & {
  label: string;
  icon?: IconName;
  kind?: ButtonKind;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const palette = usePalette();
  const looks: Record<ButtonKind, { back: string; front: keyof Palette }> = {
    primary: { back: palette.primary, front: 'onPrimary' },
    secondary: { back: palette.surfaceMuted, front: 'text' },
    plain: { back: 'transparent', front: 'primary' },
    danger: { back: 'transparent', front: 'danger' },
  };
  const look = looks[kind];
  return (
    <Tap
      {...props}
      disabled={disabled || busy}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      style={[
        {
          minHeight: MIN_TARGET, paddingHorizontal: space.l, paddingVertical: space.s, borderRadius: radius.m, flexDirection: 'row',
          alignItems: 'center', justifyContent: 'center', gap: space.s, backgroundColor: look.back,
        },
        style,
      ]}>
      {busy ? <ActivityIndicator color={palette[look.front]} /> : icon && <Icon name={icon} size={20} tone={look.front} />}
      <Txt variant="strong" tone={look.front} style={{ flexShrink: 1, textAlign: 'center' }}>{label}</Txt>
    </Tap>
  );
}

export function IconButton({ icon, label, tone = 'text', style, ...props }: Omit<PressableProps, 'style'> & {
  icon: IconName;
  label: string;
  tone?: keyof Palette;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Tap
      {...props}
      accessibilityLabel={label}
      style={[{ width: MIN_TARGET, height: MIN_TARGET, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Icon name={icon} tone={tone} />
    </Tap>
  );
}

export function Card({ style, ...props }: ComponentProps<typeof View>) {
  const palette = usePalette();
  return (
    <View
      {...props}
      style={[
        { backgroundColor: palette.surface, borderRadius: radius.l, borderWidth: 1, borderColor: palette.border, padding: space.l },
        style,
      ]}
    />
  );
}

export function Section({ title, action, children, hint }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s }}>
        <View style={{ flex: 1 }}>
          <Txt variant="title" accessibilityRole="header">{title}</Txt>
          {hint && <Txt variant="small" tone="textMuted">{hint}</Txt>}
        </View>
        {action}
      </View>
      {children}
    </View>
  );
}

/**
 * Text style and height of an input. Android can measure an empty height for
 * the text of an input inside a row, which hides it, so the height is explicit
 * and follows the text size chosen on the phone.
 */
function useInputStyle(): TextStyle {
  const { fontScale } = useWindowDimensions();
  const { fontFamily, fontSize, lineHeight } = type.body;
  return { fontFamily, fontSize, minHeight: Math.max(MIN_TARGET - 2, Math.ceil(lineHeight * fontScale) + 2 * space.s) };
}

type FieldProps = TextInputProps & {
  label: string;
  hideLabel?: boolean;
  error?: string;
  hint?: string;
  suffix?: string;
  prefix?: string;
  containerStyle?: StyleProp<ViewStyle>;
};

export function Field({ label, hideLabel, error, hint, prefix, suffix, containerStyle, style, onFocus, onBlur, ...props }: FieldProps) {
  const palette = usePalette();
  const inputStyle = useInputStyle();
  const [focused, setFocused] = useState(false);
  const color = error ? palette.danger : focused ? palette.primary : palette.fieldBorder;
  const note = error ?? hint;
  return (
    <View style={[{ gap: space.xs }, containerStyle]}>
      {/* The input already announces its label. */}
      {!hideLabel && <Txt variant="label" tone="textMuted" aria-hidden importantForAccessibility="no">{label}</Txt>}
      <View
        style={{
          flexDirection: 'row', alignItems: 'center', minHeight: MIN_TARGET, borderRadius: radius.s, borderWidth: 1,
          borderColor: color, backgroundColor: palette.surface, paddingHorizontal: space.m, gap: space.xs,
          boxShadow: focused || error ? `inset 0 0 0 1px ${color}` : undefined,
        }}>
        {prefix ? <Txt tone="textMuted">{prefix}</Txt> : null}
        <TextInput
          testID={label}
          accessibilityLabel={error ? `${label}. ${error}` : label}
          placeholderTextColor={palette.textMuted}
          selectionColor={palette.chart}
          cursorColor={palette.primary}
          {...props}
          onFocus={(event) => { setFocused(true); onFocus?.(event); }}
          onBlur={(event) => { setFocused(false); onBlur?.(event); }}
          style={[
            inputStyle,
            { flex: 1, minWidth: 0, color: palette.text, paddingVertical: space.s, paddingHorizontal: 0 },
            // The browser preview draws its own focus ring.
            process.env.EXPO_OS === 'web' && ({ outlineStyle: 'none' } as unknown as TextStyle),
            style,
          ]}
        />
        {suffix ? <Txt tone="textMuted">{suffix}</Txt> : null}
      </View>
      {note ? (
        <Txt variant="small" tone={error ? 'danger' : 'textMuted'} accessibilityLiveRegion={error ? 'polite' : 'none'}>{note}</Txt>
      ) : null}
    </View>
  );
}

export function NumberField({ value, onChangeText, style, hint, onBlur, onSelectionChange, ...props }: FieldProps & { value: string; onChangeText(text: string): void }) {
  // Stored values need no explanation, only what is being typed.
  const [edited, setEdited] = useState(false);
  // What the next edit replaces. A ref: it changes without anything to redraw.
  const selection = useRef<{ start: number; end: number } | undefined>(undefined);
  return (
    <Field
      placeholder="0"
      {...props}
      value={value}
      hint={(edited && decimalHint(value)) || hint}
      onSelectionChange={(event) => {
        selection.current = event.nativeEvent.selection;
        onSelectionChange?.(event);
      }}
      onChangeText={(text) => {
        setEdited(true);
        onChangeText(editNumber(value, text, selection.current));
        selection.current = undefined;
      }}
      onBlur={(event) => {
        selection.current = undefined;
        const tidy = normalizeNumber(value);
        if (tidy !== value) onChangeText(tidy);
        onBlur?.(event);
      }}
      keyboardType="decimal-pad"
      autoComplete="off"
      style={[{ fontVariant: ['tabular-nums'] }, style]}
    />
  );
}

export function SearchField({ value, onChangeText, label }: { value: string; onChangeText(text: string): void; label: string }) {
  const palette = usePalette();
  const inputStyle = useInputStyle();
  return (
    <View
      style={{
        flexDirection: 'row', alignItems: 'center', minHeight: MIN_TARGET, borderRadius: radius.m, paddingLeft: space.m,
        backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.fieldBorder, gap: space.s,
      }}>
      <Icon name="magnify" size={20} tone="textMuted" />
      <TextInput
        testID={label}
        value={value}
        onChangeText={onChangeText}
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={palette.textMuted}
        cursorColor={palette.primary}
        selectionColor={palette.chart}
        returnKeyType="search"
        autoCorrect={false}
        style={[
          inputStyle, { flex: 1, minWidth: 0, color: palette.text, paddingVertical: space.s },
          process.env.EXPO_OS === 'web' && ({ outlineStyle: 'none' } as unknown as TextStyle),
        ]}
      />
      {value ? <IconButton icon="close" label="Borrar búsqueda" tone="textMuted" onPress={() => onChangeText('')} /> : null}
    </View>
  );
}

export function Chip({ label, selected, icon, onPress }: { label: string; selected?: boolean; icon?: IconName; onPress(): void }) {
  const palette = usePalette();
  return (
    <Tap
      onPress={onPress}
      accessibilityState={{ selected: !!selected }}
      hitSlop={{ top: 4, bottom: 4 }}
      style={{
        minHeight: 40, paddingHorizontal: space.m, borderRadius: radius.full, flexDirection: 'row', alignItems: 'center', gap: space.xs,
        backgroundColor: selected ? palette.primarySoft : palette.surface, borderWidth: 1,
        borderColor: selected ? palette.primary : palette.border,
      }}>
      {icon && <Icon name={icon} size={16} tone={selected ? 'onPrimarySoft' : 'textMuted'} />}
      <Txt variant="label" tone={selected ? 'onPrimarySoft' : 'text'} numberOfLines={1}>{label}</Txt>
    </Tap>
  );
}

/** Horizontal strip that bleeds to the screen edges. */
export function ChipStrip({ children, inset = space.l }: { children: ReactNode; inset?: number }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={{ marginHorizontal: -inset, flexGrow: 0 }}
      contentContainerStyle={{ gap: space.s, paddingHorizontal: inset, paddingVertical: space.xs }}>
      {children}
    </ScrollView>
  );
}

export function Segmented<T extends string | number>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; icon?: IconName }[];
  onChange(value: T): void;
}) {
  const palette = usePalette();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', backgroundColor: palette.surfaceMuted, borderRadius: radius.m, padding: space.xs, gap: space.xs }}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Tap
            key={option.value}
            accessibilityRole="radio"
            aria-checked={selected}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            style={{
              flex: 1, minHeight: MIN_TARGET - 4, paddingHorizontal: space.xs, borderRadius: radius.s, flexDirection: 'row', gap: space.xs,
              alignItems: 'center', justifyContent: 'center', borderWidth: 1,
              backgroundColor: selected ? palette.surface : 'transparent', borderColor: selected ? palette.primary : 'transparent',
            }}>
            {option.icon && <Icon name={option.icon} size={16} tone={selected ? 'primary' : 'textMuted'} />}
            <Txt variant="label" tone={selected ? 'primary' : 'textMuted'} numberOfLines={1}>{option.label}</Txt>
          </Tap>
        );
      })}
    </View>
  );
}

export function EmptyState({ icon, title, body, children }: { icon: IconName; title: string; body: string; children?: ReactNode }) {
  const palette = usePalette();
  return (
    <View style={{ alignItems: 'center', gap: space.s, paddingVertical: space.xxl, paddingHorizontal: space.l }}>
      <View
        style={{
          width: 72, height: 72, borderRadius: radius.full, backgroundColor: palette.surfaceMuted, alignItems: 'center',
          justifyContent: 'center', marginBottom: space.s,
        }}>
        <Icon name={icon} size={32} tone="textMuted" />
      </View>
      <Txt variant="title" style={{ textAlign: 'center' }}>{title}</Txt>
      <Txt tone="textMuted" style={{ textAlign: 'center', maxWidth: 320 }}>{body}</Txt>
      {children && <View style={{ gap: space.s, marginTop: space.l, alignSelf: 'stretch' }}>{children}</View>}
    </View>
  );
}

/** Label on the left, figure on the right. */
export function Line({ label, value, strong, hint }: { label: string; value: string; strong?: boolean; hint?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.l }}>
      <Txt variant={strong ? 'strong' : 'body'} tone={strong ? 'text' : 'textMuted'} style={{ flexShrink: 1 }}>
        {label}{hint ? <Txt variant="small" tone="textMuted">{`  ${hint}`}</Txt> : null}
      </Txt>
      <Txt variant={strong ? 'strong' : 'body'} numeric selectable>{value}</Txt>
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: usePalette().border }} />;
}
