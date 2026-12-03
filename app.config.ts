import type { ExpoConfig } from 'expo/config';

const flavor = process.env.APP_FLAVOR === 'fdroid' ? 'fdroid' : 'play';
const isPlay = flavor === 'play';
const easProjectId = process.env.EAS_PROJECT_ID ?? '8ea1a4e5-3cd9-4353-834c-313b83c8ad58';
const notificationPlugin: NonNullable<ExpoConfig['plugins']>[number] = ['expo-notifications', { color: '#89b4fa', defaultChannel: 'herdr-updates' }];

const config: ExpoConfig = {
  name: 'Herdr Remote',
  slug: 'herdr-remote',
  scheme: 'herdr-remote',
  version: '0.2.0',
  orientation: 'default',
  userInterfaceStyle: 'automatic',
  runtimeVersion: isPlay ? { policy: 'appVersion' } : undefined,
  updates: isPlay
    ? easProjectId ? { url: `https://u.expo.dev/${easProjectId}`, fallbackToCacheTimeout: 0, checkAutomatically: 'NEVER' } : undefined
    : { enabled: false, checkAutomatically: 'NEVER' },
  extra: {
    appFlavor: flavor,
    ...(easProjectId ? { eas: { projectId: easProjectId } } : {}),
  },
  android: {
    package: 'dev.herdr.remote',
    versionCode: 2,
    ...(isPlay && process.env.GOOGLE_SERVICES_FILE ? { googleServicesFile: process.env.GOOGLE_SERVICES_FILE } : {}),
    permissions: [
      'INTERNET',
      'FOREGROUND_SERVICE',
      'FOREGROUND_SERVICE_SPECIAL_USE',
      'POST_NOTIFICATIONS',
      'WAKE_LOCK',
    ],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-localization',
    ['expo-build-properties', { android: { minSdkVersion: 24, newArchEnabled: true } }],
    ...(isPlay
      ? [
          'expo-updates',
          notificationPlugin,
        ]
      : []),
  ],
  experiments: { typedRoutes: true },
};

export default config;
