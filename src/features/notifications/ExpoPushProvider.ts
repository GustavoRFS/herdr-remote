import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { savePushRegistration, getDeviceId, deletePushRegistration } from './registrationStorage';
import type { DevicePushRegistration } from './types';
import type { PushProvider } from './PushProvider';
import i18n from '@/i18n';

export const expoPushProvider: PushProvider = {
  async register(): Promise<DevicePushRegistration> {
    if (Platform.OS !== 'android') throw new Error('FCM push is available only in the Android Play Store build.');
    const permissions = await Notifications.getPermissionsAsync();
    const granted = permissions.granted || (await Notifications.requestPermissionsAsync()).granted;
    if (!granted) throw new Error('Notification permission was not granted.');
    await Notifications.setNotificationChannelAsync('herdr-updates', {
      name: i18n.t('notifications.channel'),
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 200, 250],
      lightColor: '#89b4fa',
    });
    const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId || projectId === 'REPLACE_WITH_EAS_PROJECT_ID') throw new Error('Set EAS_PROJECT_ID in the Play Store release configuration before enabling FCM push.');
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    const registration: DevicePushRegistration = { deviceId: await getDeviceId(), provider: 'fcm', expoPushToken: token };
    await savePushRegistration(registration);
    return registration;
  },

  async unregister() {
    await deletePushRegistration();
  },
};
