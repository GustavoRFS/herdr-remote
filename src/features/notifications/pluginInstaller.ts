import { herdrClient } from '@/lib/herdr/HerdrClient';
import { notificationPluginFiles, notificationPluginVersion } from './pluginBundle.generated';
import { sshClient } from '@/lib/ssh/SshClient';
import { useConnectionsStore } from '@/state/connections';

export const NOTIFICATION_PLUGIN_ID = 'dev.herdr.remote-notify';

export type PluginInstallState = 'missing' | 'current' | 'outdated';

export async function installNotificationPlugin(connectionId: string, consent: boolean) {
  if (!consent) throw new Error('Plugin installation requires explicit confirmation');
  const profile = useConnectionsStore.getState().profiles.find((entry) => entry.id === connectionId);
  if (!profile) throw new Error('This connection was removed.');

  const nodeVersion = await sshClient.runHostOperation(profile, 'node-version');
  const major = Number(nodeVersion.match(/v?(\d+)/)?.[1] ?? 0);
  if (major < 18) throw new Error('This host needs Node.js 18 or newer to run the short-lived notification plugin. Herdr itself is not changed.');

  const installedPath = await sshClient.writePluginFiles(profile, notificationPluginFiles, `${notificationPluginVersion}-${Date.now()}`);
  await herdrClient.linkPlugin(connectionId, installedPath);
  const plugins = await herdrClient.listPlugins(connectionId);
  const linked = plugins.find((plugin) => plugin.id === NOTIFICATION_PLUGIN_ID);
  if (!linked || linked.version !== notificationPluginVersion) throw new Error('Herdr did not confirm the uploaded notification plugin.');
  useConnectionsStore.getState().setNotificationPluginPath(connectionId, installedPath);
  return { path: installedPath, version: linked.version };
}
