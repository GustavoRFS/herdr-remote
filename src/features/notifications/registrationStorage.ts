import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import type { DevicePushRegistration } from './types';

const registrationKey = 'herdr.push-registration.v1';
const deviceIdKey = 'herdr.push-device-id.v1';
const vapidKey = 'herdr.push-vapid-key.v1';

export async function getDeviceId() {
  let id = await SecureStore.getItemAsync(deviceIdKey);
  if (!id) {
    id = Crypto.randomUUID();
    await SecureStore.setItemAsync(deviceIdKey, id, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  }
  return id;
}

export async function savePushRegistration(value: DevicePushRegistration) {
  await SecureStore.setItemAsync(registrationKey, JSON.stringify(value), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
}

export async function loadPushRegistration(): Promise<DevicePushRegistration | null> {
  const value = await SecureStore.getItemAsync(registrationKey);
  return value ? JSON.parse(value) as DevicePushRegistration : null;
}

export async function deletePushRegistration() {
  await SecureStore.deleteItemAsync(registrationKey);
}

export async function saveVapidKeyPair(keys: { privateKey: string; publicKey: string }) {
  await SecureStore.setItemAsync(vapidKey, JSON.stringify(keys), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
}

export async function loadVapidKeyPair(): Promise<{ privateKey: string; publicKey: string } | null> {
  const value = await SecureStore.getItemAsync(vapidKey);
  return value ? JSON.parse(value) as { privateKey: string; publicKey: string } : null;
}
