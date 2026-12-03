import { useConnectionsStore } from '@/state/connections';
import { sshClient, type TerminalControlFrame, type TerminalControlSession } from '@/lib/ssh/SshClient';
import { assertMinimumVersion, parseJsonOutput, parsePanes, parsePaneLayout, parsePlugins, parseTabs, parseVersion, parseWorkspaces } from './parsers';
import type { HerdrPane, HerdrPaneFrame, HerdrPaneLayout, HerdrPlugin, HerdrTab, HerdrWorkspace } from './types';

function profileFor(connectionId: string) {
  const profile = useConnectionsStore.getState().profiles.find((entry) => entry.id === connectionId);
  if (!profile) throw new Error('This connection was removed.');
  return profile;
}

export type PluginStatus = { status: 'missing' | 'current' | 'outdated'; installedVersion?: string };

const lastWorkspaceDiagnostics = new Map<string, string>();
const lastParsedWorkspaceDiagnostics = new Map<string, string>();

export class HerdrClient {
  async connect(connectionId: string) {
    const profile = profileFor(connectionId);
    await sshClient.connect(profile);
    useConnectionsStore.getState().setLastConnected(connectionId, Date.now());
    return this.getCapabilities(connectionId);
  }

  async getCapabilities(connectionId: string) {
    const profile = profileFor(connectionId);
    const result = await sshClient.runHerdr(profile, { kind: 'version' });
    const version = parseVersion(result);
    assertMinimumVersion(version);
    return { version };
  }

  async listPlugins(connectionId: string): Promise<HerdrPlugin[]> {
    const profile = profileFor(connectionId);
    return parsePlugins(await sshClient.runHerdr(profile, { kind: 'plugins-list' }));
  }

  async checkNotificationPlugin(connectionId: string, desiredVersion: string, appManagedPath?: string): Promise<PluginStatus> {
    const plugins = await this.listPlugins(connectionId);
    const installed = plugins.find((plugin) => plugin.id === 'dev.herdr.remote-notify');
    if (!installed) return { status: 'missing' };
    if (!appManagedPath) return { status: 'missing', installedVersion: installed.version };
    return installed.version === desiredVersion ? { status: 'current', installedVersion: installed.version } : { status: 'outdated', installedVersion: installed.version };
  }

  async listWorkspaces(connectionId: string): Promise<HerdrWorkspace[]> {
    const profile = profileFor(connectionId);
    const raw = await sshClient.runHerdr(profile, { kind: 'workspaces-list' });
    if (__DEV__ && lastWorkspaceDiagnostics.get(connectionId) !== raw) {
      lastWorkspaceDiagnostics.set(connectionId, raw);
      console.info('[Herdr debug][workspace-list-raw]', JSON.stringify({ connectionId, raw }, null, 2));
    }
    const workspaces = parseWorkspaces(raw);
    if (__DEV__) {
      const signature = JSON.stringify(workspaces);
      if (lastParsedWorkspaceDiagnostics.get(connectionId) !== signature) {
        lastParsedWorkspaceDiagnostics.set(connectionId, signature);
        console.info('[Herdr debug][workspace-list-parsed]', JSON.stringify({ connectionId, workspaces }, null, 2));
      }
    }
    return workspaces;
  }

  async listTabs(connectionId: string, workspaceId: string): Promise<HerdrTab[]> {
    const profile = profileFor(connectionId);
    return parseTabs(await sshClient.runHerdr(profile, { kind: 'tabs-list', workspaceId }));
  }

  async listPanes(connectionId: string, workspaceId: string): Promise<HerdrPane[]> {
    const profile = profileFor(connectionId);
    return parsePanes(await sshClient.runHerdr(profile, { kind: 'panes-list', workspaceId }));
  }

  async getPaneLayout(connectionId: string, paneId: string): Promise<HerdrPaneLayout> {
    const profile = profileFor(connectionId);
    return parsePaneLayout(await sshClient.runHerdr(profile, { kind: 'layout-get', paneId }));
  }

  async readPane(connectionId: string, paneId: string) {
    const profile = profileFor(connectionId);
    return sshClient.runHerdr(profile, { kind: 'pane-read', paneId, lines: 100 });
  }

  async readPaneFrame(connectionId: string, paneId: string, columns: number, rows: number): Promise<HerdrPaneFrame> {
    if (!Number.isInteger(columns) || columns < 1 || columns > 1000 || !Number.isInteger(rows) || rows < 1 || rows > 500) {
      throw new Error('Invalid remote terminal dimensions');
    }
    const profile = profileFor(connectionId);
    const text = await sshClient.runHerdr(profile, { kind: 'pane-read-frame', paneId });
    return { text, columns, rows };
  }

  async sendPrompt(connectionId: string, paneId: string, text: string) {
    const profile = profileFor(connectionId);
    return sshClient.runHerdr(profile, { kind: 'agent-prompt', paneId, text });
  }

  async sendText(connectionId: string, paneId: string, text: string) {
    const profile = profileFor(connectionId);
    return sshClient.runHerdr(profile, { kind: 'pane-send-text', paneId, text });
  }

  async sendKeys(connectionId: string, paneId: string, keys: string[]) {
    const profile = profileFor(connectionId);
    return sshClient.runHerdr(profile, { kind: 'pane-send-keys', paneId, keys });
  }

  openTerminalControl(connectionId: string, paneId: string, columns: number, rows: number, onFrame: (frame: TerminalControlFrame) => void, onClosed: (error?: Error) => void): Promise<TerminalControlSession> {
    return sshClient.openTerminalControl(profileFor(connectionId), paneId, columns, rows, onFrame, onClosed);
  }

  async linkPlugin(connectionId: string, path: string) {
    const profile = profileFor(connectionId);
    await sshClient.runHerdr(profile, { kind: 'plugin-link', path });
  }
}

export const herdrClient = new HerdrClient();
