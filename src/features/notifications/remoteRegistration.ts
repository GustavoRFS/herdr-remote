import { getDeviceId, loadPushRegistration } from './registrationStorage';
import { sshClient } from '@/lib/ssh/SshClient';
import { herdrClient } from '@/lib/herdr/HerdrClient';
import { useConnectionsStore } from '@/state/connections';
import { usePreferencesStore } from '@/state/preferences';

export async function syncRemoteRegistration(connectionId: string) {
  const state = useConnectionsStore.getState();
  const profile = state.profiles.find((item) => item.id === connectionId);
  if (!profile?.notificationPluginPath) return;

  const linked = (await herdrClient.listPlugins(connectionId)).some((plugin) => plugin.id === 'dev.herdr.remote-notify');
  if (!linked) {
    state.setNotificationPluginPath(connectionId, undefined);
    return;
  }

  const mode = usePreferencesStore.getState().notificationMode;
  const language = usePreferencesStore.getState().language;
  let stored = await loadPushRegistration();
  if (mode === 'unifiedpush') {
    const { unifiedPushProvider } = await import('./UnifiedPushProvider');
    stored = await unifiedPushProvider.refreshRegistration();
  }
  const wantsPush = mode === 'fcm' || mode === 'unifiedpush';
  const registration = wantsPush && stored?.provider === mode ? stored : null;
  const configDirectory = (await sshClient.runHerdr(profile, { kind: 'plugin-config-dir' })).trim();
  if (!configDirectory || configDirectory.length > 1024 || /[\r\n\0]/.test(configDirectory)) {
    throw new Error('Herdr returned an invalid plugin configuration path.');
  }
  await sshClient.syncPluginRegistration(
    profile,
    profile.notificationPluginPath,
    configDirectory,
    registration ? 'register' : 'unregister',
    registration ? { ...registration, connectionId, language } : { deviceId: await getDeviceId() },
  );
}

export async function syncAllRemoteRegistrations() {
  const profiles = useConnectionsStore.getState().profiles;
  const results = await Promise.allSettled(profiles.map((profile) => syncRemoteRegistration(profile.id)));
  return results.filter((result) => result.status === 'rejected').length;
}
