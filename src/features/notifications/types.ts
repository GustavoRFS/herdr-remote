export type NotificationMode = 'fcm' | 'unifiedpush' | 'local' | 'disabled';

export type DevicePushRegistration = {
  deviceId: string;
  provider: 'fcm' | 'unifiedpush';
  expoPushToken?: string;
  endpoint?: string;
  p256dh?: string;
  auth?: string;
  vapidPrivateKey?: string;
  vapidPublicKey?: string;
};
