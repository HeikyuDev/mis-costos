import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { useFonts } from 'expo-font';
import { getPendingResultAsync } from 'expo-image-picker';
import { Stack, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { deleteDraftFile, readDraftFile } from '@/data/draft-file';
import { shareRescueCopy } from '@/data/rescue';
import { DEFAULT_SETTINGS, type Settings } from '@/domain/types';
import { recoverDraft } from '@/state/draft-recovery';
import { setRecoveredDraft } from '@/state/recovered';
import { StoreProvider, useLibrary, useStore } from '@/state/store';
import { Button, EmptyState } from '@/ui/components';
import { DialogProvider, useDialogs } from '@/ui/overlay';
import { fonts } from '@/ui/theme';
import { ThemeProvider, usePalette } from '@/ui/theme-context';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { state, reload, setState } = useLibrary();
  const [fontsLoaded, fontError] = useFonts({ Figtree_400Regular, Figtree_600SemiBold });
  // The splash stays until the saved theme is known, so the wrong one never shows.
  const ready = state.status !== 'loading' && (fontsLoaded || !!fontError);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  const onSettings = useCallback(
    (settings: Settings) => setState((current) => (current.status === 'ready' ? { ...current, settings } : current)),
    [setState],
  );

  if (!ready) return null;
  if (state.status !== 'ready') {
    return (
      <ThemeProvider preference={DEFAULT_SETTINGS.theme}>
        <DialogProvider>
          {state.status === 'failed' && <Failure newerData={state.newerData} onRetry={state.retry} />}
        </DialogProvider>
      </ThemeProvider>
    );
  }
  return (
    <ThemeProvider preference={state.settings.theme}>
      <DialogProvider>
        <StoreProvider loaded={state} reload={reload} onSettings={onSettings}>
          <Navigator />
        </StoreProvider>
      </DialogProvider>
    </ThemeProvider>
  );
}

function Failure({ newerData, onRetry }: { newerData: boolean; onRetry(): void }) {
  const dialogs = useDialogs();
  const [sharing, setSharing] = useState(false);

  async function share() {
    setSharing(true);
    try {
      await shareRescueCopy();
    } catch (error) {
      console.error(error);
      await dialogs.tell('No se pudo crear la copia', 'Libere espacio en el teléfono y pruebe de nuevo.');
    } finally {
      setSharing(false);
    }
  }

  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: usePalette().background }}>
      <EmptyState
        icon="alert-circle-outline"
        title={newerData ? 'Actualice la aplicación' : 'No se pudieron abrir los datos'}
        body={newerData
          ? 'Sus datos se guardaron con una versión más nueva de Mis Costos. Instálela encima de esta, sin desinstalar, para verlos.'
          : 'Siguen guardados en el teléfono. No desinstale la aplicación ni borre sus datos: guarde antes una copia de rescate.'}>
        <Button label="Reintentar" onPress={onRetry} />
        <Button kind="secondary" icon="share-variant-outline" label="Guardar copia de rescate" busy={sharing} onPress={share} />
      </EmptyState>
    </View>
  );
}

/** Reopens the recipe that was being edited when Android closed the app behind the camera. */
function useDraftRecovery() {
  const { library } = useStore();
  const checked = useRef(false);
  useEffect(() => {
    if (checked.current) return;
    checked.current = true;
    recoverDraft(library, {
      read: readDraftFile,
      clear: deleteDraftFile,
      async pendingPhoto() {
        const result = await getPendingResultAsync();
        return (result && 'assets' in result && result.assets?.[0]) || null;
      },
    })
      .then((recovered) => {
        if (!recovered) return;
        setRecoveredDraft(recovered);
        router.push({ pathname: '/recipe/edit', params: { recovered: '1' } });
      })
      .catch((error: unknown) => console.error(error));
  }, [library]);
}

function Navigator() {
  const palette = usePalette();
  useDraftRecovery();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: palette.background },
        headerShadowVisible: false,
        headerTintColor: palette.text,
        headerTitleStyle: { fontFamily: fonts.semibold, fontSize: 20 },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: palette.background },
      }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="recipe/[id]" options={{ title: '' }} />
      <Stack.Screen name="recipe/edit" options={{ title: 'Nueva receta' }} />
      <Stack.Screen name="ingredient/edit" options={{ title: 'Nuevo ingrediente' }} />
      <Stack.Screen name="licenses" options={{ title: 'Licencias' }} />
    </Stack>
  );
}
