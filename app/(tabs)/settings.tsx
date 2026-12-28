import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { pickBackup, saveBackup, shareBackup } from '@/data/files';
import { parseBackup } from '@/domain/backup';
import { parseNumber, toNumberInput } from '@/domain/numbers';
import type { Settings, ThemePreference } from '@/domain/types';
import { useStore } from '@/state/store';
import { Button, Card, Field, NumberField, Section, Segmented, Txt } from '@/ui/components';
import { plural } from '@/ui/labels';
import { Sheet, SheetRow, useDialogs } from '@/ui/overlay';
import { Page, TabHeader } from '@/ui/screen';
import { space } from '@/ui/theme';

const THEMES: { value: ThemePreference; label: string; icon: 'white-balance-sunny' | 'weather-night' | 'theme-light-dark' }[] = [
  { value: 'light', label: 'Claro', icon: 'white-balance-sunny' },
  { value: 'dark', label: 'Oscuro', icon: 'weather-night' },
  { value: 'system', label: 'Sistema', icon: 'theme-light-dark' },
];

function backupName(): string {
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, '0');
  return `mis-costos-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`;
}

export default function SettingsScreen() {
  const store = useStore();
  const { settings, library, money } = store;
  const dialogs = useDialogs();
  const [exporting, setExporting] = useState(false);
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [rounding, setRounding] = useState(() => (settings.roundTo ? toNumberInput(settings.roundTo) : ''));

  function change(next: Partial<Settings>) {
    store.updateSettings(next).catch(() => dialogs.tell('No se guardó el ajuste', 'Pruebe de nuevo.'));
  }

  async function exportTo(target: 'folder' | 'share') {
    setExporting(false);
    setBusy('export');
    try {
      const { content, missingPhotos } = await store.exportBackup();
      const missing = missingPhotos ? ` Faltan ${plural(missingPhotos, 'foto', 'fotos')} que ya no se encuentran en este teléfono.` : '';
      if (target === 'share') {
        await shareBackup(backupName(), content);
        if (missing) await dialogs.tell('Respaldo sin algunas fotos', missing.trim());
      } else if (await saveBackup(backupName(), content)) {
        await dialogs.tell('Respaldo guardado', `Cópielo a otro teléfono e impórtelo desde esta misma pantalla.${missing}`);
      }
    } catch (error) {
      console.error(error);
      await dialogs.tell('No se exportó el respaldo', 'Pruebe con otra carpeta o use Compartir.');
    } finally {
      setBusy(null);
    }
  }

  async function importBackup() {
    setBusy('import');
    try {
      const content = await pickBackup();
      if (content === null) return;
      const result = parseBackup(content);
      if (!result.ok) return await dialogs.tell('No se puede importar', result.error);
      const { recipes, ingredients } = result.backup;
      const confirmed = await dialogs.ask({
        title: '¿Reemplazar todos los datos?',
        message: `El respaldo tiene ${plural(recipes.length, 'receta', 'recetas')} y ${plural(ingredients.length, 'ingrediente', 'ingredientes')}. Se borrarán ${plural(library.recipes.length, 'receta', 'recetas')} y ${plural(library.ingredients.length, 'ingrediente', 'ingredientes')} de este teléfono.`,
        confirm: 'Reemplazar',
        danger: true,
      });
      if (!confirmed) return;
      await store.importBackup(result.backup);
      setRounding(result.backup.settings.roundTo ? toNumberInput(result.backup.settings.roundTo) : '');
      await dialogs.tell('Datos importados', `Ya puede usar ${plural(recipes.length, 'receta', 'recetas')} en este teléfono.`);
    } catch (error) {
      console.error(error);
      await dialogs.tell('No se importó el respaldo', 'Sus datos actuales no cambiaron. Pruebe de nuevo.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Page tab>
      <View style={{ gap: space.s }}>
        <TabHeader title="Ajustes" />
        <Section title="Apariencia">
          <Segmented label="Apariencia" value={settings.theme} options={THEMES} onChange={(theme) => change({ theme })} />
        </Section>
      </View>

      <Section title="Precios">
        <Card style={{ gap: space.l }}>
          <Field label="Símbolo de moneda" value={settings.currencySymbol} onChangeText={(text) => change({ currencySymbol: text.trim() })} maxLength={5} autoCapitalize="characters" autoCorrect={false} />
          <View style={{ gap: space.xs }}>
            <Txt variant="label" tone="textMuted">Decimales</Txt>
            <Segmented label="Decimales" value={settings.decimals} options={[{ value: 0, label: '0' }, { value: 2, label: '2' }, { value: 3, label: '3' }]} onChange={(decimals) => change({ decimals })} />
          </View>
          <NumberField
            label="Redondear el precio por porción a múltiplos de"
            prefix={settings.currencySymbol}
            value={rounding}
            placeholder="Sin redondeo"
            onChangeText={(text) => { setRounding(text); change({ roundTo: parseNumber(text) ?? 0 }); }}
            hint={settings.roundTo > 0 ? `Siempre hacia arriba, en pasos de ${money(settings.roundTo)}.` : 'Por ejemplo, con 50 un precio de 1.230 pasa a 1.250.'}
          />
        </Card>
      </Section>

      <Section title="Sus datos">
        <Card style={{ gap: space.m }}>
          <Txt tone="textMuted">
            {`${plural(library.recipes.length, 'receta', 'recetas')} y ${plural(library.ingredients.length, 'ingrediente', 'ingredientes')}, solo en este teléfono. Exporte un respaldo para no perderlos o para pasarlos a otro.`}
          </Txt>
          <Button kind="secondary" icon="export-variant" label="Exportar respaldo" busy={busy === 'export'} disabled={!!busy} onPress={() => setExporting(true)} />
          <Button kind="secondary" icon="import" label="Importar respaldo" busy={busy === 'import'} disabled={!!busy} onPress={importBackup} />
        </Card>
      </Section>

      <View style={{ gap: space.s, alignItems: 'center' }}>
        <Txt variant="small" tone="textMuted" style={{ textAlign: 'center' }}>
          {`Mis Costos ${Constants.expoConfig?.version ?? ''}\nSin anuncios, sin cuentas y sin conexión.`}
        </Txt>
        <Button kind="plain" label="Licencias de terceros" onPress={() => router.push('/licenses')} />
      </View>

      <Sheet visible={exporting} onClose={() => setExporting(false)} title="Exportar respaldo">
        <SheetRow icon="folder-outline" label="Guardar en una carpeta" onPress={() => void exportTo('folder')} />
        <SheetRow icon="share-variant-outline" label="Compartir" detail="WhatsApp, correo, Drive…" onPress={() => void exportTo('share')} />
      </Sheet>
    </Page>
  );
}
