import type { SshHostKey } from '@osuki-dev/react-native-ssh';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { HostKeyConfirmationRequired } from '@/lib/ssh/SshClient';

export function HostKeyPrompt({ challenge, busy, onTrust, onCancel }: {
  challenge: HostKeyConfirmationRequired | null;
  busy: boolean;
  onTrust: (key: SshHostKey) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  return (
    <Modal visible={Boolean(challenge)} transparent animationType="fade" onRequestClose={busy ? undefined : onCancel}>
      <View className="flex-1 items-center justify-center bg-black/60 px-5">
        <Pressable className="absolute inset-0" onPress={busy ? undefined : onCancel} />
        {challenge && (
          <View className="w-full max-w-md rounded-3xl border border-border bg-background p-5">
            <Text className="text-xl font-bold text-foreground">{challenge.previous ? t('connections.changedKey') : t('connections.hostKeyTitle')}</Text>
            <Text className="mt-3 text-sm leading-6 text-muted-foreground">{t('connections.hostKeyDescription')}</Text>
            {challenge.previous && <KeyField label="Impressão digital anterior" value={challenge.previous.fingerprint} />}
            <KeyField label="Impressão digital recebida" value={challenge.observed.fingerprint} />
            <KeyField label="Algoritmo" value={challenge.observed.algorithm} />
            <Text selectable className="mt-2 text-xs text-muted-foreground">{challenge.observed.publicKey}</Text>
            <View className="mt-5 gap-3">
              <Button label={busy ? t('common.loading') : t('connections.trustHost')} disabled={busy} onPress={() => onTrust(challenge.observed)} />
              <Button label={t('common.cancel')} variant="outline" disabled={busy} onPress={onCancel} />
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

function KeyField({ label, value }: { label: string; value: string }) {
  return <View className="mt-4"><Text className="mb-1 text-xs font-semibold uppercase text-muted-foreground">{label}</Text><Text selectable className="font-mono text-sm text-foreground">{value}</Text></View>;
}
