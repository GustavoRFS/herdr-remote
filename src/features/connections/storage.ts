import * as SecureStore from 'expo-secure-store';

import type { ConnectionCredential } from './types';

const credentialKey = (id: string) => `ssh-credential-${id}`;
const hostKeyKey = (id: string) => `ssh-host-key-${id}`;

export async function saveCredential(id: string, credential: ConnectionCredential) {
  await SecureStore.setItemAsync(credentialKey(id), JSON.stringify(credential), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function loadCredential(id: string): Promise<ConnectionCredential | null> {
  const value = await SecureStore.getItemAsync(credentialKey(id));
  return value ? JSON.parse(value) as ConnectionCredential : null;
}

export async function removeCredential(id: string) {
  await Promise.all([
    SecureStore.deleteItemAsync(credentialKey(id)),
    SecureStore.deleteItemAsync(hostKeyKey(id)),
  ]);
}

export async function getPinnedHostKey(id: string): Promise<string | null> {
  return SecureStore.getItemAsync(hostKeyKey(id));
}

export async function pinHostKey(id: string, fingerprint: string) {
  await SecureStore.setItemAsync(hostKeyKey(id), fingerprint, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}
