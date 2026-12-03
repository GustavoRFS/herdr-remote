import { useLocalSearchParams, useNavigation, useIsFocused, router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { usePanesQuery, usePaneLayoutQuery, useTabsQuery, useWorkspacesQuery, connectionKeys } from '@/features/connections/queries';
import { PanePager } from '@/features/panes/PanePager';
import { useConnectionsStore } from '@/state/connections';
import { usePreferencesStore } from '@/state/preferences';
import { useAppTheme } from '@/theme/ThemeProvider';

export default function WorkspaceScreen() {
  const { connectionId, workspaceId, tabId, paneId, workspaceLabel: routeWorkspaceLabel } = useLocalSearchParams<{ connectionId: string; workspaceId: string; tabId: string; paneId?: string; workspaceLabel?: string }>();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isFocused = useIsFocused();
  const { colors } = useAppTheme();
  const terminalFontSize = usePreferencesStore((state) => state.terminalFontSize);
  const setTerminalFontSize = usePreferencesStore((state) => state.setTerminalFontSize);
  const updateWorkspaceCache = useConnectionsStore((state) => state.setWorkspaceCache);
  const queryClient = useQueryClient();
  const workspaceHeight = useRef(0);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const workspacesQuery = useWorkspacesQuery(connectionId);
  const tabsQuery = useTabsQuery(connectionId, workspaceId);
  const panesQuery = usePanesQuery(connectionId, workspaceId);
  const tabs = tabsQuery.data ?? [];
  const workspace = workspacesQuery.data?.find((entry) => entry.workspace_id === workspaceId);
  const workspaceLabel = routeWorkspaceLabel || workspace?.label || t('workspace.panes');
  const activeTab = tabs.find((tab) => tab.tab_id === tabId);
  const tabPanes = (panesQuery.data ?? []).filter((pane) => pane.tab_id === tabId);
  const layoutPaneId = tabPanes.find((pane) => pane.focused)?.pane_id ?? tabPanes[0]?.pane_id ?? '';
  const layoutQuery = usePaneLayoutQuery(connectionId, layoutPaneId);

  useEffect(() => {
    if (!workspacesQuery.data) return;
    updateWorkspaceCache(connectionId, workspacesQuery.data.map((entry) => ({
      id: entry.workspace_id,
      label: entry.label,
      tabId: entry.active_tab_id,
      worktree: entry.worktree,
    })));
  }, [connectionId, updateWorkspaceCache, workspacesQuery.data]);

  useEffect(() => {
    navigation.setOptions({
      title: workspaceLabel,
      headerRight: () => (
        <View className="flex-row items-center gap-1">
          <Pressable accessibilityRole="button" accessibilityLabel={t('settings.terminalFontDecrease')} hitSlop={8} onPress={() => setTerminalFontSize(terminalFontSize - 1)} className="h-9 w-9 items-center justify-center rounded-md active:bg-muted">
            <Text style={{ color: colors.foreground }} className="text-sm font-semibold">A−</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('settings.terminalFontIncrease')} hitSlop={8} onPress={() => setTerminalFontSize(terminalFontSize + 1)} className="h-9 w-9 items-center justify-center rounded-md active:bg-muted">
            <Text style={{ color: colors.foreground }} className="text-sm font-semibold">A+</Text>
          </Pressable>
        </View>
      ),
    });
  }, [colors.foreground, navigation, setTerminalFontSize, t, terminalFontSize, workspaceLabel]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) => {
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    if (tabs.length > 0 && !activeTab) {
      const next = tabs.find((tab) => tab.focused) ?? tabs[0];
      router.replace({ pathname: '/(drawer)/workspace/[connectionId]/[workspaceId]/[tabId]', params: { connectionId, workspaceId, tabId: next.tab_id, workspaceLabel } });
    }
  }, [activeTab, connectionId, tabs, workspaceId, workspaceLabel]);

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: connectionKeys.tabs(connectionId, workspaceId) }),
      queryClient.invalidateQueries({ queryKey: connectionKeys.panes(connectionId, workspaceId) }),
      queryClient.invalidateQueries({ queryKey: connectionKeys.workspaces(connectionId) }),
    ]);
  }

  const loading = tabsQuery.isLoading || panesQuery.isLoading || (Boolean(layoutPaneId) && layoutQuery.isLoading);
  const error = tabsQuery.error ?? panesQuery.error ?? layoutQuery.error;
  const workspaceContainerStyle = Platform.OS === 'android' && keyboardHeight > 0 && workspaceHeight.current > 0
    ? { height: Math.max(0, workspaceHeight.current - keyboardHeight), flex: 0, minHeight: 0 }
    : { flex: 1, minHeight: 0 };

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <View
        style={workspaceContainerStyle}
        onLayout={(event) => {
          if (keyboardHeight === 0) workspaceHeight.current = event.nativeEvent.layout.height;
        }}
      >
        <KeyboardAvoidingView className="min-h-0 flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {loading ? (
            <View className="flex-1 items-center justify-center gap-3"><ActivityIndicator color={colors.primary} /><Text className="text-sm text-muted-foreground">{t('common.loading')}</Text></View>
          ) : error ? (
            <View className="flex-1 justify-center p-5"><Card className="gap-3"><Text className="text-sm leading-5 text-destructive">{error.message}</Text><Button label={t('workspace.refresh')} variant="outline" onPress={() => void refresh()} /></Card></View>
          ) : layoutQuery.data && panesQuery.data ? (
            <PanePager key={`${tabId}:${layoutQuery.data.focused_pane_id}:${paneId ?? ''}`} connectionId={connectionId} initialPaneId={paneId} layout={layoutQuery.data} panes={tabPanes} isFocused={isFocused} />
          ) : (
            <View className="flex-1 items-center justify-center p-6"><Text className="text-center text-sm text-muted-foreground">{t('connections.noWorkspaces')}</Text></View>
          )}
        </KeyboardAvoidingView>
      </View>
    </SafeAreaView>
  );
}
