import * as SecureStore from 'expo-secure-store';
import type { SshHostKey } from '@osuki-dev/react-native-ssh';

export type TrustedHostKey = Pick<SshHostKey, 'algorithm' | 'fingerprint' | 'publicKey'>;

const storageKey = (connectionId: string) => `ssh-host-key-${connectionId}`;

export async function getTrustedHostKey(connectionId: string): Promise<TrustedHostKey | null> {
  const value = await SecureStore.getItemAsync(storageKey(connectionId));
  return value ? JSON.parse(value) as TrustedHostKey : null;
}

export async function trustHostKey(connectionId: string, key: TrustedHostKey): Promise<void> {
  await SecureStore.setItemAsync(storageKey(connectionId), JSON.stringify(key), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}
