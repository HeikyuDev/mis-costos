import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '@/ui/components';
import { fonts } from '@/ui/theme';
import { usePalette } from '@/ui/theme-context';

const TABS: { name: string; title: string; icon: IconName; active: IconName }[] = [
  { name: 'index', title: 'Recetas', icon: 'notebook-outline', active: 'notebook' },
  { name: 'ingredients', title: 'Ingredientes', icon: 'basket-outline', active: 'basket' },
  { name: 'stats', title: 'Estadísticas', icon: 'chart-box-outline', active: 'chart-box' },
  { name: 'settings', title: 'Ajustes', icon: 'cog-outline', active: 'cog' },
];

export default function TabsLayout() {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: palette.background },
        tabBarActiveTintColor: palette.primary,
        tabBarInactiveTintColor: palette.textMuted,
        tabBarHideOnKeyboard: true,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 12 },
        tabBarStyle: {
          backgroundColor: palette.surface, borderTopColor: palette.border, elevation: 0, height: 64 + insets.bottom, paddingTop: 6,
        },
      }}>
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ focused }) => <Icon name={focused ? tab.active : tab.icon} tone={focused ? 'primary' : 'textMuted'} />,
          }}
        />
      ))}
    </Tabs>
  );
}
