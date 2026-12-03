import { useLocalSearchParams, router, useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, CheckCircle2, Computer, RefreshCw, Timer, WifiOff } from 'lucide-react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { HostKeyPrompt } from '@/features/connections/HostKeyPrompt';
import { connectionKeys, useConnectionQuery, useWorkspacesQuery } from '@/features/connections/queries';
import { useConnectionsStore } from '@/state/connections';
import { trustHostKey } from '@/lib/ssh/HostKeyStore';
import { HostKeyConfirmationRequired } from '@/lib/ssh/SshClient';
import { herdrClient } from '@/lib/herdr/HerdrClient';
import { installNotificationPlugin } from '@/features/notifications/pluginInstaller';
import { PluginSetupModal } from '@/features/notifications/PluginSetupModal';
import { syncRemoteRegistration } from '@/features/notifications/remoteRegistration';
import { usePreferencesStore } from '@/state/preferences';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { HerdrWorkspace } from '@/lib/herdr/types';

export default function ConnectionScreen() {
  const { connectionId, workspaceId: requestedWorkspaceId, tabId: requestedTabId, paneId: requestedPaneId, attempt: connectAttempt } = useLocalSearchParams<{
    connectionId: string;
    workspaceId?: string;
    tabId?: string;
    paneId?: string;
    attempt?: string;
  }>();
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const profile = useConnectionsStore((state) => state.profiles.find((item) => item.id === connectionId));
  const updateWorkspaceCache = useConnectionsStore((state) => state.setWorkspaceCache);
  const notificationMode = usePreferencesStore((state) => state.notificationMode);
  const language = usePreferencesStore((state) => state.language);
  const connectionQuery = useConnectionQuery(connectionId);
  const workspaceQuery = useWorkspacesQuery(connectionId, Boolean(connectionQuery.data));
  const [hostKeyChallenge, setHostKeyChallenge] = useState<HostKeyConfirmationRequired | null>(null);
  const [trustingKey, setTrustingKey] = useState(false);
  const [installingPlugin, setInstallingPlugin] = useState(false);
  const [dismissedPluginPrompt, setDismissedPluginPrompt] = useState(false);
  const [checkingConnection, setCheckingConnection] = useState(false);
  const syncedPluginSignature = useRef('');
  const destinationStarted = useRef(false);
  const connectionCheckInProgress = useRef(false);
  const lastConnectAttempt = useRef('');

  const pushMode = notificationMode === 'fcm' || notificationMode === 'unifiedpush';
  const pluginQuery = useQuery({
    queryKey: [...connectionKeys.connection(connectionId), 'notification-plugin'],
    queryFn: async () => {
      const state = await herdrClient.checkNotificationPlugin(connectionId, '0.1.0', profile?.notificationPluginPath);
      return state;
    },
    enabled: Boolean(connectionQuery.data && pushMode),
    retry: false,
  });

  const reconnect = useCallback(async () => {
    connectionCheckInProgress.current = true;
    setCheckingConnection(true);
    try {
      const result = await connectionQuery.refetch();
      if (result.isSuccess && pushMode) await pluginQuery.refetch();
      return result;
    } finally {
      connectionCheckInProgress.current = false;
      setCheckingConnection(false);
    }
  }, [connectionQuery.refetch, pluginQuery.refetch, pushMode]);

  useFocusEffect(useCallback(() => {
    const attemptKey = `${connectionId}:${connectAttempt ?? 'initial'}`;
    if (lastConnectAttempt.current === attemptKey) return;
    lastConnectAttempt.current = attemptKey;
    destinationStarted.current = false;
    setDismissedPluginPrompt(false);
    void reconnect();
  }, [connectAttempt, connectionId, reconnect]));

  useEffect(() => {
    if (connectionQuery.error instanceof HostKeyConfirmationRequired) setHostKeyChallenge(connectionQuery.error);
  }, [connectionQuery.error]);

  useEffect(() => {
    if (workspaceQuery.data && connectionId) {
      updateWorkspaceCache(connectionId, workspaceQuery.data.map((workspace) => ({
        id: workspace.workspace_id,
        label: workspace.label,
        tabId: workspace.active_tab_id,
        worktree: workspace.worktree,
      })));
    }
  }, [connectionId, updateWorkspaceCache, workspaceQuery.data]);

  useEffect(() => {
    if (!requestedWorkspaceId || !workspaceQuery.data || !connectionQuery.isSuccess || checkingConnection || connectionCheckInProgress.current || destinationStarted.current) return;
    if (pushMode) {
      if (pluginQuery.isPending || pluginQuery.isFetching) return;
      const needsSetup = pluginQuery.data?.status === 'missing' || pluginQuery.data?.status === 'outdated';
      if (needsSetup && !dismissedPluginPrompt) return;
    }
    const workspace = workspaceQuery.data.find((item) => item.workspace_id === requestedWorkspaceId);
    if (!workspace) return;
    destinationStarted.current = true;
    void openWorkspace(workspace, requestedTabId, requestedPaneId, true);
  }, [checkingConnection, connectionQuery.isSuccess, dismissedPluginPrompt, pluginQuery.data?.status, pluginQuery.isFetching, pluginQuery.isPending, pushMode, requestedPaneId, requestedTabId, requestedWorkspaceId, workspaceQuery.data]);

  useEffect(() => {
    if (!connectionQuery.isSuccess || !profile?.notificationPluginPath || installingPlugin) return;
    const signature = `${connectionId}:${profile.notificationPluginPath}:${notificationMode}:${language}`;
    if (syncedPluginSignature.current === signature) return;
    if (pushMode && pluginQuery.data?.status !== 'current') return;
    syncedPluginSignature.current = signature;
    void syncRemoteRegistration(connectionId).catch((error) => {
      syncedPluginSignature.current = '';
      Alert.alert(t('plugin.title'), error instanceof Error ? error.message : t('plugin.failed'));
    });
  }, [connectionId, connectionQuery.isSuccess, installingPlugin, language, notificationMode, pluginQuery.data?.status, profile?.notificationPluginPath, pushMode, t]);

  async function acceptHostKey(key: HostKeyConfirmationRequired['observed']) {
    if (!connectionId) return;
    setTrustingKey(true);
    try {
      await trustHostKey(connectionId, key);
      await reconnect();
      setHostKeyChallenge(null);
    } finally {
      setTrustingKey(false);
    }
  }

  async function setupPlugin() {
    if (!connectionId) return;
    setInstallingPlugin(true);
    try {
      await installNotificationPlugin(connectionId, true);
      await pluginQuery.refetch();
      syncedPluginSignature.current = `${connectionId}:${useConnectionsStore.getState().profiles.find((entry) => entry.id === connectionId)?.notificationPluginPath ?? ''}:${notificationMode}:${language}`;
      await syncRemoteRegistration(connectionId);
      setDismissedPluginPrompt(true);
      Alert.alert(t('plugin.title'), t('plugin.updated'));
    } catch (error) {
      setDismissedPluginPrompt(true);
      Alert.alert(t('plugin.title'), error instanceof Error ? error.message : t('plugin.failed'));
    } finally {
      setInstallingPlugin(false);
    }
  }

  async function openWorkspace(workspace: HerdrWorkspace, preferredTabId?: string, paneId?: string, replaceCurrentRoute = false) {
    if (!connectionId) return;
    try {
      const tabs = await herdrClient.listTabs(connectionId, workspace.workspace_id);
      const tabId = (preferredTabId && tabs.some((tab) => tab.tab_id === preferredTabId) ? preferredTabId : undefined)
        || (tabs.some((tab) => tab.tab_id === workspace.active_tab_id) ? workspace.active_tab_id : undefined)
        || tabs.find((tab) => tab.focused)?.tab_id
        || tabs[0]?.tab_id;
      if (!tabId) throw new Error(t('connections.noWorkspaces'));
      updateWorkspaceCache(connectionId, (workspaceQuery.data ?? [workspace]).map((entry) => ({
        id: entry.workspace_id,
        label: entry.label,
        tabId: entry.workspace_id === workspace.workspace_id ? tabId : entry.active_tab_id,
        worktree: entry.worktree,
      })));
      const route = { pathname: '/(drawer)/workspace/[connectionId]/[workspaceId]/[tabId]' as const, params: { connectionId, workspaceId: workspace.workspace_id, tabId, paneId, workspaceLabel: workspace.label } };
      if (replaceCurrentRoute) router.replace(route);
      else router.push(route);
    } catch (error) {
      Alert.alert(workspace.label, error instanceof Error ? error.message : t('errors.remote', { message: '' }));
    }
  }

  if (!profile) {
    return <SafeAreaView className="flex-1 items-center justify-center bg-background"><Text className="text-foreground">{t('connections.emptyTitle')}</Text></SafeAreaView>;
  }

  const hostError = connectionQuery.error instanceof Error ? connectionQuery.error.message : t('errors.connection');
  const keyError = connectionQuery.error instanceof HostKeyConfirmationRequired;
  const pluginNeedsSetup = pushMode && connectionQuery.isSuccess && !checkingConnection && (pluginQuery.data?.status === 'missing' || pluginQuery.data?.status === 'outdated') && !dismissedPluginPrompt;

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <ScrollView className="flex-1" contentContainerClassName="gap-5 p-5 pb-10">
        <Card className="flex-row items-center gap-4">
          <View className="h-12 w-12 items-center justify-center rounded-xl bg-muted"><Computer size={24} color={colors.primary} /></View>
          <View className="flex-1">
            <Text className="text-lg font-bold text-foreground">{profile.name}</Text>
            <Text className="mt-1 text-sm text-muted-foreground">{profile.username}@{profile.host}:{profile.port}</Text>
          </View>
          {connectionQuery.isSuccess ? <CheckCircle2 size={22} color={colors.success} /> : connectionQuery.isError ? <WifiOff size={22} color={colors.destructive} /> : <ActivityIndicator color={colors.primary} />}
        </Card>

        {connectionQuery.isPending && <Card className="flex-row items-center gap-3"><ActivityIndicator color={colors.primary} /><Text className="text-muted-foreground">Conectando por SSH…</Text></Card>}
        {connectionQuery.isError && !keyError && (
          <Card className="gap-3 border-destructive/40">
            <View className="flex-row items-center gap-2"><AlertCircle size={18} color={colors.destructive} /><Text className="font-semibold text-foreground">{t('errors.connection')}</Text></View>
            <Text selectable className="text-sm leading-5 text-muted-foreground">{hostError}</Text>
            <Button label={t('workspace.refresh')} leading={<RefreshCw size={16} color={colors.primaryForeground} />} onPress={() => {
              destinationStarted.current = false;
              setDismissedPluginPrompt(false);
              void reconnect();
            }} />
          </Card>
        )}

        {connectionQuery.isSuccess && <View className="flex-row items-center gap-2 rounded-xl bg-success/10 px-4 py-3"><CheckCircle2 size={18} color={colors.success} /><Text className="flex-1 text-sm text-foreground">Herdr {connectionQuery.data.version.raw} · {t('common.connected')}</Text></View>}

        {workspaceQuery.isLoading && <Card className="flex-row items-center gap-3"><ActivityIndicator color={colors.primary} /><Text className="text-muted-foreground">{t('common.loading')}</Text></Card>}
        {workspaceQuery.isError && <Card className="gap-3"><Text className="text-sm text-muted-foreground">{workspaceQuery.error.message}</Text><Button label={t('workspace.refresh')} variant="outline" onPress={() => void workspaceQuery.refetch()} /></Card>}
        {workspaceQuery.data && (
          <View className="gap-3">
            <View className="flex-row items-center justify-between"><Text className="text-xl font-bold text-foreground">{t('connections.workspaces')}</Text><Text className="text-sm text-muted-foreground">{workspaceQuery.data.length}</Text></View>
            {workspaceQuery.data.length === 0 && <Card className="items-center gap-3 py-7"><Timer size={22} color={colors.mutedForeground} /><Text className="text-center text-sm text-muted-foreground">{t('connections.noWorkspaces')}</Text></Card>}
            {workspaceQuery.data.map((workspace) => (
              <View key={workspace.workspace_id} className="gap-2">
                <Pressable onPress={() => void openWorkspace(workspace)}>
                  <Card className="flex-row items-center gap-3">
                    <View className="h-10 w-10 items-center justify-center rounded-lg bg-muted"><Text className="font-bold text-primary">{workspace.number}</Text></View>
                    <View className="flex-1"><Text className="font-semibold text-foreground">{workspace.label}</Text><Text className="mt-1 text-xs text-muted-foreground">{workspace.pane_count} {t('workspace.panes').toLowerCase()}</Text></View>
                    {workspace.agent_status === 'blocked' && <View className="h-2.5 w-2.5 rounded-full bg-destructive" />}
                    {workspace.agent_status === 'working' && <View className="h-2.5 w-2.5 rounded-full bg-warning" />}
                    <Text className="text-xl text-muted-foreground">›</Text>
                  </Card>
                </Pressable>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <HostKeyPrompt
        challenge={hostKeyChallenge}
        busy={trustingKey}
        onTrust={(key) => void acceptHostKey(key)}
        onCancel={() => setHostKeyChallenge(null)}
      />
      <PluginSetupModal
        visible={pluginNeedsSetup}
        outdated={pluginQuery.data?.status === 'outdated'}
        busy={installingPlugin}
        onDismiss={() => setDismissedPluginPrompt(true)}
        onInstall={() => void setupPlugin()}
      />
    </SafeAreaView>
  );
}
