import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from './components';
import { space } from './theme';

const MAX_WIDTH = 640;

/** Large title used by the tab screens. */
export function TabHeader({ title, action }: { title: string; action?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + space.m, minHeight: insets.top + 64, flexDirection: 'row', alignItems: 'center' }}>
      <Txt variant="display" accessibilityRole="header" style={{ flex: 1 }}>{title}</Txt>
      {action}
    </View>
  );
}

/** Scrolling page, with an optional bar pinned above the keyboard. `tab` pages draw their own header. */
export function Page({ children, footer, tab = false }: { children: ReactNode; footer?: ReactNode; tab?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={tab ? 0 : insets.top + 56} style={{ flex: 1 }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: space.l, paddingTop: tab ? 0 : space.s, gap: space.xl, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center',
          paddingBottom: space.xxl + (!tab && !footer ? insets.bottom : 0),
        }}>
        {children}
      </ScrollView>
      {footer}
    </KeyboardAvoidingView>
  );
}

export const listContent = {
  paddingHorizontal: space.l, gap: space.m, paddingBottom: 104, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center',
} as const;

/** Main action of a list, floating within thumb reach. */
export function FloatingAction({ children }: { children: ReactNode }) {
  return <View style={{ position: 'absolute', right: space.l, bottom: space.l }}>{children}</View>;
}
