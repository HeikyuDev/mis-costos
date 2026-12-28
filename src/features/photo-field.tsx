import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { View } from 'react-native';
import { photoUri, storePhoto } from '@/data/photos';
import type { PickedPhoto } from '@/state/draft-recovery';
import { withSafetyDraft } from '@/state/safety-draft';
import { Button } from '@/ui/components';
import { Sheet, SheetRow, useDialogs } from '@/ui/overlay';
import { radius, space } from '@/ui/theme';

/** Takes, picks and stores the photo. Android may close the app while the camera is open. */
export function usePhotoPicker({ beforeOpen, afterReturn, onPhoto }: {
  beforeOpen(): void;
  afterReturn(): void;
  onPhoto(photo: string): void;
}) {
  const dialogs = useDialogs();
  const [busy, setBusy] = useState(false);

  async function attach(photo: PickedPhoto) {
    setBusy(true);
    try {
      onPhoto(await storePhoto(photo.uri, photo.width, photo.height));
    } catch (error) {
      console.error(error);
      await dialogs.tell('No se pudo usar la foto', 'Pruebe con otra imagen.');
    } finally {
      setBusy(false);
    }
  }

  async function pick(source: 'camera' | 'library') {
    let photo: PickedPhoto | undefined;
    try {
      if (source === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        return await dialogs.tell('Cámara sin permiso', 'Habilite la cámara en los ajustes del teléfono o elija una foto de la galería.');
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
      const result = await withSafetyDraft(
        beforeOpen,
        () => (source === 'camera' ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options)),
        afterReturn,
      );
      photo = result.assets?.[0];
    } catch (error) {
      console.error(error);
      return await dialogs.tell('No se pudo abrir', source === 'camera' ? 'Pruebe con una foto de la galería.' : 'Pruebe de nuevo.');
    }
    if (photo) await attach(photo);
  }

  return { busy, attach, pick };
}

export function PhotoField({ photo, picker, onRemove }: {
  photo: string | null;
  picker: ReturnType<typeof usePhotoPicker>;
  onRemove(): void;
}) {
  const [choosing, setChoosing] = useState(false);
  function choose(source: 'camera' | 'library') {
    setChoosing(false);
    void picker.pick(source);
  }
  return (
    <>
      {photo ? (
        <View style={{ gap: space.s }}>
          <Image source={photoUri(photo)} contentFit="cover" accessibilityLabel="Foto de la receta" style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radius.l }} />
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button kind="secondary" label="Cambiar foto" style={{ flex: 1 }} busy={picker.busy} onPress={() => setChoosing(true)} />
            <Button kind="danger" label="Quitar" accessibilityLabel="Quitar foto" onPress={onRemove} />
          </View>
        </View>
      ) : (
        <Button kind="secondary" icon="camera-outline" label="Agregar foto (opcional)" busy={picker.busy} onPress={() => setChoosing(true)} />
      )}
      <Sheet visible={choosing} onClose={() => setChoosing(false)} title="Foto de la receta">
        <SheetRow icon="camera-outline" label="Tomar foto" onPress={() => choose('camera')} />
        <SheetRow icon="image-outline" label="Elegir de la galería" onPress={() => choose('library')} />
      </Sheet>
    </>
  );
}
