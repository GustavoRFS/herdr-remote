import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireNativeModule } from 'expo-modules-core';
import { PermissionsAndroid, Platform } from 'react-native';

import i18n from '@/i18n';
import { herdrClient } from '@/lib/herdr/HerdrClient';
import type { HerdrAgentStatus } from '@/lib/herdr/types';
import { useConnectionsStore } from '@/state/connections';

type LocalMonitorNative = {
  start(wakeLock: boolean, title: string, content: string, stopLabel: string): Promise<boolean>;
  stop(): Promise<boolean>;
  isRunning(): Promise<boolean>;
  openBatterySettings(): Promise<boolean>;
  showNotification(title: string, content: string, paneId: string, workspaceId: string, tabId: string, connectionId: string): Promise<boolean>;
};

type Snapshot = Record<string, { status: HerdrAgentStatus; workspaceId: string; tabId: string; workspaceLabel: string; paneLabel: string }>;
const native = requireNativeModule<LocalMonitorNative>('HerdrLocalMonitor');
const snapshotKey = 'herdr.local-monitor.snapshot.v1';
const pollIntervalMs = 15_000;
let timer: ReturnType<typeof setInterval> | undefined;
let polling = false;

async function requestNotifications() {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return true;
  const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  if (!permission) return false;
  if (await PermissionsAndroid.check(permission)) return true;
  return (await PermissionsAndroid.request(permission)) === PermissionsAndroid.RESULTS.GRANTED;
}

async function waitForServiceState(running: boolean) {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    if ((await native.isRunning()) === running) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(i18n.t('notifications.serviceStartFailed'));
}

async function readSnapshot(): Promise<Snapshot> {
  try {
    return JSON.parse((await AsyncStorage.getItem(snapshotKey)) ?? '{}') as Snapshot;
  } catch {
    return {};
  }
}

async function pollOnce() {
  if (polling) return;
  if (!(await native.isRunning())) {
    if (timer) clearInterval(timer);
    timer = undefined;
    return;
  }
  polling = true;
  try {
    const profiles = useConnectionsStore.getState().profiles;
    const previous = await readSnapshot();
    const next = { ...previous };
    await Promise.all(profiles.map(async (profile) => {
      try {
        const workspaces = await herdrClient.listWorkspaces(profile.id);
        const hostSnapshot: Snapshot = {};
        for (const workspace of workspaces) {
          const panes = await herdrClient.listPanes(profile.id, workspace.workspace_id);
          for (const pane of panes) {
            const key = `${profile.id}:${pane.pane_id}`;
            const current = {
              status: pane.agent_status,
              workspaceId: workspace.workspace_id,
              tabId: pane.tab_id,
              workspaceLabel: workspace.label,
              paneLabel: pane.label || pane.display_agent || pane.pane_id,
            };
            hostSnapshot[key] = current;
            const old = previous[key];
            if (old && old.status !== current.status && (current.status === 'blocked' || current.status === 'done')) {
              const blocked = current.status === 'blocked';
              await native.showNotification(
                i18n.t(blocked ? 'notifications.agentBlockedTitle' : 'notifications.agentDoneTitle'),
                i18n.t('notifications.agentStatusBody', { workspace: current.workspaceLabel, pane: current.paneLabel }),
                pane.pane_id,
                workspace.workspace_id,
                pane.tab_id,
                profile.id,
              );
            }
          }
        }
        for (const key of Object.keys(next)) if (key.startsWith(`${profile.id}:`)) delete next[key];
        Object.assign(next, hostSnapshot);
      } catch {
        // Preserve the last successful state for offline hosts and retry on the next interval.
      }
    }));
    await AsyncStorage.setItem(snapshotKey, JSON.stringify(next));
  } finally {
    polling = false;
  }
}

function beginPolling() {
  if (timer) return;
  void pollOnce();
  timer = setInterval(() => void pollOnce(), pollIntervalMs);
}

export async function startLocalMonitoring(wakeLock: boolean) {
  if (!(await requestNotifications())) throw new Error(i18n.t('notifications.permissionRequired'));
  await native.start(wakeLock, i18n.t('notifications.monitoring'), i18n.t('notifications.monitoringDescription'), i18n.t('notifications.stopMonitoring'));
  await waitForServiceState(true);
  beginPolling();
}

export async function stopLocalMonitoring() {
  if (timer) clearInterval(timer);
  timer = undefined;
  if (await native.isRunning()) {
    await native.stop();
    await waitForServiceState(false);
  }
}

export async function resumeLocalMonitoringIfRunning(enabled: boolean) {
  const active = await native.isRunning();
  if (active && enabled) beginPolling();
  else if (active) await stopLocalMonitoring();
}

export async function restartLocalMonitoring(wakeLock: boolean) {
  if (!(await requestNotifications())) throw new Error(i18n.t('notifications.permissionRequired'));
  await native.start(wakeLock, i18n.t('notifications.monitoring'), i18n.t('notifications.monitoringDescription'), i18n.t('notifications.stopMonitoring'));
  await waitForServiceState(true);
  beginPolling();
}

export async function isLocalMonitoringRunning() {
  return native.isRunning();
}

export async function openBatteryOptimizationSettings() {
  return native.openBatterySettings();
}
