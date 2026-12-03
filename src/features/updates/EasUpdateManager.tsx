import * as Updates from 'expo-updates';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Modal, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { usePreferencesStore } from '@/state/preferences';
import { useAppTheme } from '@/theme/ThemeProvider';

const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1_000;

export function EasUpdateManager() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const preferencesHydrated = usePreferencesStore((state) => state.hydrated);
  const [availableUpdateId, setAvailableUpdateId] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);
  const [installFailed, setInstallFailed] = useState(false);
  const dismissedUpdateIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!preferencesHydrated || !Updates.isEnabled || !Updates.channel) return;

    let disposed = false;
    let checking = false;

    const checkForUpdate = async () => {
      if (disposed || checking || AppState.currentState !== 'active') return;
      checking = true;
      try {
        const result = await Updates.checkForUpdateAsync();
        if (!disposed && result.isAvailable && result.manifest.id !== dismissedUpdateIdRef.current) {
          setAvailableUpdateId(result.manifest.id);
          setInstallFailed(false);
        }
      } catch {
        // Offline devices and builds without a usable EAS channel should keep running normally.
      } finally {
        checking = false;
      }
    };

    void checkForUpdate();
    const interval = setInterval(() => { void checkForUpdate(); }, UPDATE_CHECK_INTERVAL_MS);
    const appState = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void checkForUpdate();
    });

    return () => {
      disposed = true;
      clearInterval(interval);
      appState.remove();
    };
  }, [preferencesHydrated]);

  function cancelUpdate() {
    if (availableUpdateId) dismissedUpdateIdRef.current = availableUpdateId;
    setAvailableUpdateId(null);
    setInstallFailed(false);
  }

  async function installUpdate() {
    if (installing) return;
    setInstalling(true);
    setInstallFailed(false);
    try {
      const result = await Updates.fetchUpdateAsync();
      if (result.isNew) {
        await Updates.reloadAsync();
        return;
      }
      setAvailableUpdateId(null);
      setInstalling(false);
    } catch {
      setInstallFailed(true);
      setInstalling(false);
    }
  }

  return (
    <Modal
      visible={availableUpdateId !== null}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={cancelUpdate}
    >
      <View className="flex-1 items-center justify-center px-6" style={{ backgroundColor: 'rgba(0,0,0,0.55)' }}>
        <View
          accessibilityViewIsModal
          className="w-full max-w-md rounded-2xl border p-5"
          style={{ backgroundColor: colors.card, borderColor: colors.border }}
        >
          <Text className="text-lg font-bold" style={{ color: colors.foreground }}>{t('updates.title')}</Text>
          <Text className="mt-2 text-sm leading-5" style={{ color: colors.mutedForeground }}>{t('updates.message')}</Text>

          {installing && (
            <View className="mt-4 flex-row items-center gap-2">
              <ActivityIndicator color={colors.primary} />
              <Text className="flex-1 text-sm" style={{ color: colors.mutedForeground }}>{t('updates.installing')}</Text>
            </View>
          )}
          {installFailed && <Text accessibilityRole="alert" className="mt-4 text-sm leading-5" style={{ color: colors.destructive }}>{t('updates.failed')}</Text>}

          <View className="mt-5 flex-row gap-3">
            <Pressable
              accessibilityRole="button"
              disabled={installing}
              onPress={cancelUpdate}
              className="min-h-11 flex-1 items-center justify-center rounded-xl border px-4 py-2 disabled:opacity-50"
              style={{ borderColor: colors.border, backgroundColor: colors.background }}
            >
              <Text className="text-center text-base font-semibold" style={{ color: colors.foreground }}>{t('common.cancel')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={installing}
              onPress={() => void installUpdate()}
              className="min-h-11 flex-1 items-center justify-center rounded-xl px-4 py-2 disabled:opacity-50"
              style={{ backgroundColor: colors.primary }}
            >
              <Text className="text-center text-base font-semibold" style={{ color: colors.primaryForeground }}>{t('common.install')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
