import { requireNativeModule, type EventSubscription } from 'expo-modules-core';
import { PermissionsAndroid, Platform } from 'react-native';

import { deletePushRegistration, getDeviceId, loadVapidKeyPair, savePushRegistration, saveVapidKeyPair } from './registrationStorage';
import type { DevicePushRegistration } from './types';

type UnifiedPushEndpoint = { endpoint: string; p256dh: string; auth: string; distributor: string };
type UnifiedPushModule = {
  getDistributors(): Promise<string[]>;
  getSavedDistributor(): Promise<string | null>;
  getEndpoint(): Promise<UnifiedPushEndpoint | null>;
  generateVapidKeyPair(): Promise<{ privateKey: string; publicKey: string }>;
  register(vapid: string): Promise<boolean>;
  unregister(instance: string): Promise<void>;
  addListener(event: 'onEndpoint' | 'onMessage' | 'onError', listener: (payload: Record<string, string>) => void): EventSubscription;
};

const native = requireNativeModule<UnifiedPushModule>('HerdrUnifiedPush');
const instanceId = 'herdr-remote';

function pemFromBase64Url(value: string) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const lines = base64.match(/.{1,64}/g)?.join('\n') ?? base64;
  return `-----BEGIN PRIVATE KEY-----\n${lines}\n-----END PRIVATE KEY-----`;
}

async function ensureVapidKeyPair() {
  let keys = await loadVapidKeyPair();
  if (!keys) {
    const generated = await native.generateVapidKeyPair();
    keys = { publicKey: generated.publicKey, privateKey: pemFromBase64Url(generated.privateKey) };
    await saveVapidKeyPair(keys);
  }
  return keys;
}

async function makeRegistration(endpoint: UnifiedPushEndpoint): Promise<DevicePushRegistration> {
  const keys = await ensureVapidKeyPair();
  const registration: DevicePushRegistration = {
    deviceId: await getDeviceId(),
    provider: 'unifiedpush',
    endpoint: endpoint.endpoint,
    p256dh: endpoint.p256dh,
    auth: endpoint.auth,
    vapidPrivateKey: keys.privateKey,
    vapidPublicKey: keys.publicKey,
  };
  await savePushRegistration(registration);
  return registration;
}

async function requestNotificationPermission() {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return true;
  const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  if (!permission) return false;
  const current = await PermissionsAndroid.check(permission);
  return current || (await PermissionsAndroid.request(permission)) === PermissionsAndroid.RESULTS.GRANTED;
}

export const unifiedPushProvider = {
  getDistributors: () => native.getDistributors(),
  getSavedDistributor: () => native.getSavedDistributor(),

  async refreshRegistration(): Promise<DevicePushRegistration | null> {
    const endpoint = await native.getEndpoint();
    if (!endpoint?.endpoint || !endpoint.p256dh || !endpoint.auth) return null;
    return makeRegistration(endpoint);
  },

  async register(onMessage?: (message: Record<string, string>) => void): Promise<DevicePushRegistration> {
    if (Platform.OS !== 'android') throw new Error('UnifiedPush is supported on Android.');
    if (!(await requestNotificationPermission())) throw new Error('Notification permission was not granted.');
    const keys = await ensureVapidKeyPair();
    let subscription: EventSubscription | undefined;
    let errorSubscription: EventSubscription | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const endpointPromise = new Promise<UnifiedPushEndpoint>((resolve, reject) => {
      subscription = native.addListener('onEndpoint', (event) => resolve(event as unknown as UnifiedPushEndpoint));
      errorSubscription = native.addListener('onError', (event) => reject(new Error(event.reason || 'UnifiedPush registration failed.')));
      timeout = setTimeout(() => reject(new Error('The distributor did not return a push endpoint.')), 45_000);
    });
    const messageSubscription = onMessage ? native.addListener('onMessage', onMessage) : undefined;
    try {
      const saved = await native.getEndpoint();
      if (saved?.endpoint && saved.p256dh && saved.auth) {
        const registration = await makeRegistration(saved);
        await native.register(keys.publicKey);
        return registration;
      }
      await native.register(keys.publicKey);
      const endpoint = await endpointPromise;
      if (!endpoint.endpoint || !endpoint.p256dh || !endpoint.auth) throw new Error('The distributor returned incomplete Web Push keys.');
      return makeRegistration(endpoint);
    } finally {
      if (timeout) clearTimeout(timeout);
      subscription?.remove();
      errorSubscription?.remove();
      messageSubscription?.remove();
    }
  },

  async unregister() {
    await native.unregister(instanceId);
    await deletePushRegistration();
  },
};

let endpointSubscription: EventSubscription | undefined;
let rotationErrorSubscription: EventSubscription | undefined;

export function startUnifiedPushEndpointSync() {
  if (endpointSubscription) return () => stopUnifiedPushEndpointSync();
  endpointSubscription = native.addListener('onEndpoint', (event) => {
    const endpoint = event as unknown as UnifiedPushEndpoint;
    if (!endpoint.endpoint || !endpoint.p256dh || !endpoint.auth) return;
    void makeRegistration(endpoint)
      .then(() => import('./remoteRegistration'))
      .then(({ syncAllRemoteRegistrations }) => syncAllRemoteRegistrations())
      .catch(() => undefined);
  });
  rotationErrorSubscription = native.addListener('onError', (event) => {
    if (event.reason !== 'unregistered') return;
    void deletePushRegistration()
      .then(() => import('./remoteRegistration'))
      .then(({ syncAllRemoteRegistrations }) => syncAllRemoteRegistrations())
      .catch(() => undefined);
  });
  return () => stopUnifiedPushEndpointSync();
}

export function stopUnifiedPushEndpointSync() {
  endpointSubscription?.remove();
  rotationErrorSubscription?.remove();
  endpointSubscription = undefined;
  rotationErrorSubscription = undefined;
}
