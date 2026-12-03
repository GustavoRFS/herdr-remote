import Constants from 'expo-constants';
import * as Application from 'expo-application';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, AppState, ScrollView, Switch, Text, View } from 'react-native';
import { useEffect, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChoiceCard } from '@/components/ui/choice-card';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { usePreferencesStore } from '@/state/preferences';
import { useConnectionsStore } from '@/state/connections';
import { themeOptions } from '@/theme/palettes';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { NotificationMode } from '@/features/notifications/types';
import { configureNotificationMode } from '@/features/notifications/configureNotificationMode';
import { isLocalMonitoringRunning, openBatteryOptimizationSettings, restartLocalMonitoring, startLocalMonitoring, stopLocalMonitoring } from '@/features/notifications/LocalMonitor';

export default function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const { colors, themeName, setTheme, mode, setMode } = useAppTheme();
  const notificationMode = usePreferencesStore((state) => state.notificationMode);
  const profileCount = useConnectionsStore((state) => state.profiles.length);
  const wakeLock = usePreferencesStore((state) => state.wakeLockEnabled);
  const terminalRenderer = usePreferencesStore((state) => state.terminalRenderer);
  const setTerminalRenderer = usePreferencesStore((state) => state.setTerminalRenderer);
  const setWakeLock = usePreferencesStore((state) => state.setWakeLockEnabled);
  const setLanguage = usePreferencesStore((state) => state.setLanguage);
  const [changingMode, setChangingMode] = useState(false);
  const [monitoring, setMonitoring] = useState(false);
  const [monitorBusy, setMonitorBusy] = useState(false);
  const flavor = Constants.expoConfig?.extra?.appFlavor;
  const appVersion = Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '—';
  const buildVersion = Application.nativeBuildVersion ?? '—';
  const modes: NotificationMode[] = [flavor === 'fdroid' ? 'unifiedpush' : 'fcm', 'local', 'disabled'];

  useEffect(() => {
    const refresh = () => { void isLocalMonitoringRunning().then(setMonitoring).catch(() => setMonitoring(false)); };
    refresh();
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => subscription.remove();
  }, []);

  async function changeMode(next: NotificationMode) {
    if (changingMode || next === notificationMode) return;
    setChangingMode(true);
    try {
      const { unreachableHosts } = await configureNotificationMode(next);
      if (unreachableHosts) Alert.alert(t('notifications.modeSaved'), t('notifications.pendingHosts', { count: unreachableHosts }));
      if (next !== 'local') setMonitoring(false);
    } catch (error) {
      Alert.alert(t('notifications.setupFailed'), error instanceof Error ? error.message : t('notifications.setupFailed'));
    } finally {
      setChangingMode(false);
    }
  }

  async function toggleLocalMonitoring() {
    setMonitorBusy(true);
    try {
      if (monitoring) await stopLocalMonitoring();
      else await startLocalMonitoring(wakeLock);
      setMonitoring(!monitoring);
    } catch (error) {
      Alert.alert(t('notifications.setupFailed'), error instanceof Error ? error.message : t('notifications.setupFailed'));
    } finally {
      setMonitorBusy(false);
    }
  }

  async function toggleWakeLock(enabled: boolean) {
    setWakeLock(enabled);
    if (monitoring) {
      setMonitorBusy(true);
      try { await restartLocalMonitoring(enabled); }
      catch (error) { Alert.alert(t('notifications.setupFailed'), error instanceof Error ? error.message : t('notifications.setupFailed')); }
      finally { setMonitorBusy(false); }
    }
  }

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <ScrollView className="flex-1" contentContainerClassName="flex-grow gap-6 p-5 pb-10">
        <Section title={t('onboarding.languageTitle')}>
          <ChoiceCard title="Português (Brasil)" description="pt-BR" selected={i18n.language === 'pt-BR'} onPress={() => setLanguage('pt-BR')} />
          <ChoiceCard title="English" description="en" selected={i18n.language === 'en'} onPress={() => setLanguage('en')} />
        </Section>
        <Section title={t('onboarding.themeTitle')}>
          <Card className="flex-row items-center justify-between">
            <View><Text className="font-medium text-foreground">{t('settings.systemAppearance')}</Text><Text className="mt-1 text-xs text-muted-foreground">{mode === 'system' ? t('settings.enabled') : t('settings.manual')}</Text></View>
            <Switch value={mode === 'system'} onValueChange={(value) => setMode(value ? 'system' : 'dark')} trackColor={{ true: colors.primary }} />
          </Card>
          {themeOptions.map((theme) => <ChoiceCard key={theme.name} title={theme.label} description={t(theme.mode === 'dark' ? 'settings.dark' : 'settings.light')} selected={themeName === theme.name} onPress={() => setTheme(theme.name)} />)}
        </Section>
        <Section title={t('settings.terminalRendererTitle')}>
          <ChoiceCard title={t('settings.xtermRenderer')} description={t('settings.xtermRendererDescription')} selected={terminalRenderer === 'xterm'} onPress={() => setTerminalRenderer('xterm')} />
          <ChoiceCard title={t('settings.nativeRenderer')} description={t('settings.nativeRendererDescription')} selected={terminalRenderer === 'native'} onPress={() => setTerminalRenderer('native')} />
        </Section>
        <Section title={t('onboarding.notificationsTitle')}>
          {modes.map((value) => <ChoiceCard key={value} title={t(value === 'unifiedpush' ? 'notifications.unifiedPush' : `notifications.${value}`)} description={t(value === 'unifiedpush' ? 'notifications.unifiedPushDescription' : `notifications.${value}Description`)} selected={notificationMode === value} onPress={() => void changeMode(value)} />)}
          {changingMode && <View className="flex-row items-center gap-2"><ActivityIndicator color={colors.primary} /><Text className="text-sm text-muted-foreground">{t('common.loading')}</Text></View>}
          {notificationMode === 'local' && (
            <>
              <Card><Text className="font-semibold text-foreground">{t('notifications.batteryTitle')}</Text><Text className="mt-2 text-sm leading-5 text-muted-foreground">{t('notifications.batteryDescription')}</Text></Card>
              <Button label={t('notifications.batterySettings')} variant="outline" onPress={() => void openBatteryOptimizationSettings()} />
              <Card className="flex-row items-center justify-between gap-3">
                <Text className="flex-1 font-medium text-foreground">{t('notifications.wakeLock')}</Text>
                <Switch value={wakeLock} onValueChange={(value) => void toggleWakeLock(value)} trackColor={{ true: colors.primary }} />
              </Card>
              <Card className="gap-3">
                <Text className="text-sm text-muted-foreground">{monitoring ? t('notifications.monitoring') : t('notifications.monitoringStopped')}</Text>
                <Button label={monitorBusy ? t('common.loading') : t(monitoring ? 'notifications.stopMonitoring' : 'notifications.startMonitoring')} disabled={monitorBusy || (!monitoring && profileCount === 0)} onPress={() => void toggleLocalMonitoring()} leading={monitorBusy ? <ActivityIndicator color={colors.primaryForeground} /> : undefined} />
              </Card>
            </>
          )}
        </Section>
        <Text className="mt-auto pt-2 text-center text-xs text-muted-foreground">
          {t('settings.versionInfo', { version: appVersion, build: buildVersion })}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <View className="gap-3"><Text className="text-lg font-bold text-foreground">{title}</Text>{children}</View>;
}
