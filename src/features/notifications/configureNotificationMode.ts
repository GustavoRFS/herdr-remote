import { deletePushRegistration } from './registrationStorage';
import { syncAllRemoteRegistrations } from './remoteRegistration';
import type { NotificationMode } from './types';
import { usePreferencesStore } from '@/state/preferences';
import { stopLocalMonitoring } from './LocalMonitor';

async function unregisterProvider(mode: NotificationMode) {
  if (mode === 'fcm') {
    const { expoPushProvider } = await import('./ExpoPushProvider');
    await expoPushProvider.unregister();
  } else if (mode === 'unifiedpush') {
    const { unifiedPushProvider } = await import('./UnifiedPushProvider');
    await unifiedPushProvider.unregister();
  } else {
    await deletePushRegistration();
  }
}

async function registerProvider(mode: NotificationMode) {
  if (mode === 'fcm') {
    const { expoPushProvider } = await import('./ExpoPushProvider');
    await expoPushProvider.register();
  } else if (mode === 'unifiedpush') {
    const { unifiedPushProvider } = await import('./UnifiedPushProvider');
    await unifiedPushProvider.register();
  }
}

export async function configureNotificationMode(mode: NotificationMode) {
  const preferences = usePreferencesStore.getState();
  const previous = preferences.notificationMode;
  if (previous !== mode && (previous === 'fcm' || previous === 'unifiedpush')) {
    await unregisterProvider(previous);
  }
  if (mode === 'fcm' || mode === 'unifiedpush') await registerProvider(mode);
  else if (mode === 'local' && previous !== 'local') await deletePushRegistration();

  if (mode !== 'local') await stopLocalMonitoring();
  usePreferencesStore.getState().setNotificationMode(mode);
  const unreachableHosts = await syncAllRemoteRegistrations();
  return { unreachableHosts };
}
