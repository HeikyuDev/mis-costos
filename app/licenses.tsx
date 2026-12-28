import { FlatList } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import notices from '@/../assets/licenses.json';
import { Card, Txt } from '@/ui/components';
import { space } from '@/ui/theme';

export default function LicensesScreen() {
  const insets = useSafeAreaInsets();
  return (
    <FlatList
      data={notices}
      keyExtractor={(notice) => notice.packages[0]!}
      contentContainerStyle={{ padding: space.l, gap: space.m, paddingBottom: insets.bottom + space.xl }}
      renderItem={({ item }) => (
        <Card style={{ gap: space.s }}>
          <Txt variant="strong">{item.packages.join('\n')}</Txt>
          <Txt variant="small" tone="textMuted">{item.text}</Txt>
        </Card>
      )}
    />
  );
}
