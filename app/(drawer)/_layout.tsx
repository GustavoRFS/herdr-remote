import { Drawer } from 'expo-router/drawer';
import { useTranslation } from 'react-i18next';

import { ConnectionManager } from '@/features/connections/ConnectionManager';
import { useAppTheme } from '@/theme/ThemeProvider';

export default function DrawerLayout() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  return (
    <Drawer
      drawerContent={(props) => <ConnectionManager {...props} />}
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.foreground,
        headerTitleStyle: { color: colors.foreground, fontWeight: '700' },
        drawerStyle: { backgroundColor: colors.background, width: 310 },
        sceneStyle: { backgroundColor: colors.background },
        drawerActiveTintColor: colors.primary,
        drawerInactiveTintColor: colors.foreground,
      }}
    >
      <Drawer.Screen name="index" options={{ title: t('connections.title') }} />
      <Drawer.Screen name="connections/new" options={{ title: t('connections.newTitle') }} />
      <Drawer.Screen name="connection/[connectionId]" options={{ title: 'Herdr' }} />
      <Drawer.Screen name="workspace/[connectionId]/[workspaceId]/[tabId]" options={{ title: t('workspace.panes') }} />
      <Drawer.Screen name="settings" options={{ title: t('common.settings') }} />
    </Drawer>
  );
}
