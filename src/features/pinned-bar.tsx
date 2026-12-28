import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '@/ui/theme';
import { usePalette } from '@/ui/theme-context';

/** Bottom bar that keeps the main action and totals in sight. */
export function PinnedBar({ children }: { children: ReactNode }) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        backgroundColor: palette.surface, borderTopWidth: 1, borderColor: palette.border, paddingHorizontal: space.l,
        paddingTop: space.m, paddingBottom: insets.bottom + space.m, gap: space.m,
      }}>
      {children}
    </View>
  );
}
