import { NavigationBar } from 'expo-navigation-bar';
import { DarkTheme, DefaultTheme, ThemeProvider as NavigationTheme } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { createContext, use, useEffect, useMemo, type ReactNode } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';
import type { ThemePreference } from '@/domain/types';
import { fonts, palettes, type Palette, type Scheme } from './theme';

const PaletteContext = createContext<Palette>(palettes.light);

export function usePalette(): Palette {
  return use(PaletteContext);
}

export function useScheme(preference: ThemePreference): Scheme {
  const system = useColorScheme();
  if (preference !== 'system') return preference;
  return system === 'dark' ? 'dark' : 'light';
}

export function ThemeProvider({ preference, children }: { preference: ThemePreference; children: ReactNode }) {
  const scheme = useScheme(preference);
  const palette = palettes[scheme];

  useEffect(() => {
    // Keeps native surfaces (keyboard, system dialogs, photo cropper) in step.
    if (Platform.OS !== 'web') Appearance.setColorScheme(preference === 'system' ? 'auto' : preference);
  }, [preference]);
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palette.background);
  }, [palette]);

  const navigation = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors, primary: palette.primary, background: palette.background, card: palette.background,
        text: palette.text, border: palette.border,
      },
      fonts: {
        ...base.fonts,
        regular: { fontFamily: fonts.regular, fontWeight: '400' as const },
        medium: { fontFamily: fonts.semibold, fontWeight: '600' as const },
      },
    };
  }, [scheme, palette]);

  const barStyle = scheme === 'dark' ? 'light' : 'dark';
  return (
    <PaletteContext value={palette}>
      <NavigationTheme value={navigation}>
        <StatusBar style={barStyle} />
        {Platform.OS === 'android' && <NavigationBar style={barStyle} />}
        {children}
      </NavigationTheme>
    </PaletteContext>
  );
}
