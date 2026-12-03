import 'react-native-gesture-handler';
import '../global.css';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/i18n';
import { ThemeProvider, useAppTheme } from '@/theme/ThemeProvider';
import { usePreferencesStore } from '@/state/preferences';
import { EasUpdateManager } from '@/features/updates/EasUpdateManager';
import { resumeLocalMonitoringIfRunning } from '@/features/notifications/LocalMonitor';
import { NotificationNavigation } from '@/features/notifications/NotificationNavigation';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: true } },
});

function AppNavigator() {
  const language = usePreferencesStore((state) => state.language);
  const notificationMode = usePreferencesStore((state) => state.notificationMode);
  const preferencesHydrated = usePreferencesStore((state) => state.hydrated);
  const { mode } = useAppTheme();
  useEffect(() => { void i18n.changeLanguage(language); }, [language]);
  useEffect(() => {
    if (preferencesHydrated) void resumeLocalMonitoringIfRunning(notificationMode === 'local');
  }, [notificationMode, preferencesHydrated]);
  useEffect(() => {
    if (notificationMode !== 'unifiedpush') return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    void import('@/features/notifications/UnifiedPushProvider').then(({ startUnifiedPushEndpointSync }) => {
      if (cancelled) return;
      stop = startUnifiedPushEndpointSync();
    });
    return () => { cancelled = true; stop?.(); };
  }, [notificationMode]);

  return (
    <>
      <NotificationNavigation />
      <EasUpdateManager />
      <StatusBar style={mode === 'light' ? 'dark' : 'light'} />
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding/language" />
        <Stack.Screen name="onboarding/theme" />
        <Stack.Screen name="onboarding/notifications" />
        <Stack.Screen name="(drawer)" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider><AppNavigator /></ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
