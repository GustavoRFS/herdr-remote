import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { useAppTheme } from '@/theme/ThemeProvider';

export function PluginSetupModal({
  visible,
  outdated,
  busy,
  onDismiss,
  onInstall,
}: {
  visible: boolean;
  outdated: boolean;
  busy: boolean;
  onDismiss: () => void;
  onInstall: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={busy ? undefined : onDismiss}>
      <View className="flex-1 items-center justify-center bg-black/60 px-5">
        <Pressable className="absolute inset-0" accessibilityLabel={t('common.cancel')} onPress={busy ? undefined : onDismiss} />
        <View className="w-full max-w-md rounded-3xl border border-border bg-background p-5">
          <Text className="text-xl font-bold text-foreground">{t('plugin.title')}</Text>
          <Text className="mt-3 text-sm leading-6 text-muted-foreground">{t(outdated ? 'plugin.outdated' : 'plugin.missing')}</Text>
          <Text className="mt-2 text-sm leading-6 text-muted-foreground">{t('plugin.dataHandling')}</Text>
          <View className="mt-5 gap-3">
            <Button label={busy ? t('common.loading') : outdated ? t('common.update') : t('plugin.install')} disabled={busy} onPress={onInstall} leading={busy ? <ActivityIndicator color={colors.primaryForeground} /> : undefined} />
            <Button label={t('common.later')} variant="outline" disabled={busy} onPress={onDismiss} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
