import { Image } from 'expo-image';
import { View } from 'react-native';
import { photoUri } from '@/data/photos';
import { Icon } from './components';
import { radius } from './theme';
import { usePalette } from './theme-context';

export function Thumbnail({ photo, size = 64 }: { photo: string | null; size?: number }) {
  const palette = usePalette();
  const shape = { width: size, height: size, borderRadius: radius.m, backgroundColor: palette.surfaceMuted };
  if (photo) return <Image source={photoUri(photo)} style={shape} contentFit="cover" accessible={false} />;
  return (
    <View style={[shape, { alignItems: 'center', justifyContent: 'center' }]}>
      <Icon name="silverware-fork-knife" size={size * 0.38} tone="textMuted" />
    </View>
  );
}
