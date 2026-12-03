import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { ChoiceCard } from '@/components/ui/choice-card';
import { usePreferencesStore } from '@/state/preferences';
import type { NotificationMode } from '@/features/notifications/types';
import { configureNotificationMode } from '@/features/notifications/configureNotificationMode';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useState } from 'react';

export default function NotificationOnboarding() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const mode = usePreferencesStore((state) => state.notificationMode);
  const complete = usePreferencesStore((state) => state.completeOnboarding);
  const wakeLock = usePreferencesStore((state) => state.wakeLockEnabled);
  const setWakeLock = usePreferencesStore((state) => state.setWakeLockEnabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const flavor = Constants.expoConfig?.extra?.appFlavor;
  const modes: { id: NotificationMode; title: string; description: string }[] = [
    ...(flavor === 'fdroid' ? [{ id: 'unifiedpush' as const, title: t('notifications.unifiedPush'), description: t('notifications.unifiedPushDescription') }] : [{ id: 'fcm' as const, title: t('notifications.fcm'), description: t('notifications.fcmDescription') }]),
    { id: 'local', title: t('notifications.local'), description: t('notifications.localDescription') },
    { id: 'disabled', title: t('notifications.disabled'), description: t('notifications.disabledDescription') },
  ];

  async function chooseMode(next: NotificationMode) {
    if (busy || next === mode) return;
    setBusy(true);
    setError('');
    try {
      await configureNotificationMode(next);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('notifications.setupFailed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView className="flex-1 px-6" contentContainerClassName="flex-grow justify-center gap-5 py-8">
        <View>
          <Text className="text-3xl font-bold text-foreground">{t('onboarding.notificationsTitle')}</Text>
          <Text className="mt-2 text-base text-muted-foreground">{t('onboarding.notificationsDescription')}</Text>
        </View>
        {modes.map((option) => <ChoiceCard key={option.id} {...option} selected={mode === option.id} onPress={() => void chooseMode(option.id)} />)}
        {mode === 'local' && (
          <View className="gap-3 rounded-2xl border border-warning/50 bg-muted p-4">
            <View><Text className="font-semibold text-foreground">{t('notifications.batteryTitle')}</Text><Text className="mt-2 text-sm leading-5 text-muted-foreground">{t('notifications.batteryDescription')}</Text></View>
            <View className="flex-row items-center justify-between gap-3"><Text className="flex-1 text-sm text-foreground">{t('notifications.wakeLock')}</Text><Switch value={wakeLock} onValueChange={setWakeLock} trackColor={{ true: colors.primary }} /></View>
            <Text className="text-xs text-muted-foreground">{t('notifications.localStartLater')}</Text>
          </View>
        )}
        {error ? <Text accessibilityRole="alert" className="text-sm text-destructive">{error}</Text> : null}
        <Button label={busy ? t('common.loading') : t('onboarding.start')} disabled={busy} onPress={() => { complete(); router.replace('/(drawer)'); }} leading={busy ? <ActivityIndicator color={colors.primaryForeground} /> : undefined} />
      </ScrollView>
    </SafeAreaView>
  );
}
