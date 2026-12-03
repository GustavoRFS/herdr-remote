import { router } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { DrawerContentScrollView, DrawerItem, type DrawerContentComponentProps } from 'expo-router/drawer';
import { ChevronRight, Computer, GitBranch, PanelsTopLeft, Plus, Settings2 } from 'lucide-react-native';

import { useConnectionsStore, type CachedWorkspace } from '@/state/connections';
import { useAppTheme } from '@/theme/ThemeProvider';

type WorkspaceTreeEntry = {
  workspace: CachedWorkspace;
  children: CachedWorkspace[];
  isOrphanWorktree: boolean;
};

function buildWorkspaceTree(workspaces: CachedWorkspace[]): WorkspaceTreeEntry[] {
  const rows: WorkspaceTreeEntry[] = [];
  const parentsByRepo = new Map<string, WorkspaceTreeEntry>();
  const linkedWorktrees: CachedWorkspace[] = [];

  for (const workspace of workspaces) {
    if (workspace.worktree?.is_linked_worktree) {
      linkedWorktrees.push(workspace);
      continue;
    }

    const row: WorkspaceTreeEntry = { workspace, children: [], isOrphanWorktree: false };
    rows.push(row);
    const repoKey = workspace.worktree?.repo_key;
    if (repoKey && !parentsByRepo.has(repoKey)) parentsByRepo.set(repoKey, row);
  }

  for (const workspace of linkedWorktrees) {
    const parent = workspace.worktree?.repo_key ? parentsByRepo.get(workspace.worktree.repo_key) : undefined;
    if (parent) parent.children.push(workspace);
    else rows.push({ workspace, children: [], isOrphanWorktree: true });
  }

  return rows;
}

export function ConnectionManager(props: DrawerContentComponentProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const profiles = useConnectionsStore((state) => state.profiles);
  const workspaceCache = useConnectionsStore((state) => state.workspaceCache);

  useEffect(() => {
    if (!__DEV__) return;
    const connections = profiles.map((profile) => {
      const workspaces = workspaceCache?.[profile.id] ?? [];
      return {
        connectionId: profile.id,
        connectionName: profile.name,
        cachedWorkspaces: workspaces,
        renderedTree: buildWorkspaceTree(workspaces).map(({ workspace, children, isOrphanWorktree }) => ({
          workspace: { id: workspace.id, label: workspace.label, worktree: workspace.worktree },
          isOrphanWorktree,
          children: children.map(({ id, label, worktree }) => ({ id, label, worktree })),
        })),
      };
    });
    console.info('[Herdr debug][drawer-workspace-tree]', JSON.stringify(connections, null, 2));
  }, [profiles, workspaceCache]);

  function openWorkspace(connectionId: string, workspace: { id: string; label: string; tabId: string }) {
    if (workspace.tabId) {
      router.push({
        pathname: '/(drawer)/workspace/[connectionId]/[workspaceId]/[tabId]',
        params: { connectionId, workspaceId: workspace.id, tabId: workspace.tabId, workspaceLabel: workspace.label },
      });
      return;
    }
    router.push({
      pathname: '/(drawer)/connection/[connectionId]',
      params: { connectionId, workspaceId: workspace.id, attempt: String(Date.now()) },
    });
  }

  return (
    <DrawerContentScrollView {...props} className="flex-1 bg-background" contentContainerStyle={{ flexGrow: 1, paddingTop: 20 }}>
      <View className="flex-1">
        <View className="px-5 pb-5">
          <Text className="text-2xl font-bold text-foreground">Herdr</Text>
          <Text className="mt-1 text-sm text-muted-foreground">Remote</Text>
        </View>
        <DrawerItem
          label={t('connections.title')}
          icon={({ size }) => <Computer size={size} color={colors.primary} />}
          onPress={() => router.replace('/(drawer)')}
          labelStyle={{ color: colors.foreground, fontWeight: '600' }}
        />
        <View className="mx-5 my-3 h-px bg-border" />
        <View className="px-5 pb-2"><Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t('connections.title')}</Text></View>
        {profiles.map((profile) => (
          <View key={profile.id}>
            <Pressable
              onPress={() => router.push({ pathname: '/(drawer)/connection/[connectionId]', params: { connectionId: profile.id, attempt: String(Date.now()) } })}
              className="mx-3 mb-1 flex-row items-center gap-3 rounded-xl px-3 py-3 active:bg-muted"
            >
              <View className="h-9 w-9 items-center justify-center rounded-lg bg-muted"><Computer size={18} color={colors.primary} /></View>
              <View className="flex-1">
                <Text numberOfLines={1} className="font-medium text-foreground">{profile.name}</Text>
                <Text numberOfLines={1} className="mt-0.5 text-xs text-muted-foreground">{profile.username}@{profile.host}</Text>
              </View>
              <ChevronRight size={16} color={colors.mutedForeground} />
            </Pressable>
            {buildWorkspaceTree(workspaceCache?.[profile.id] ?? []).map(({ workspace, children, isOrphanWorktree }) => (
              <View key={workspace.id}>
                <Pressable
                  onPress={() => openWorkspace(profile.id, workspace)}
                  className={`mr-4 mb-1 flex-row items-center gap-2 rounded-lg py-2 pr-2 active:bg-muted ${isOrphanWorktree ? 'ml-12 border-l border-border pl-3' : 'ml-10 pl-2'}`}
                >
                  {isOrphanWorktree
                    ? <GitBranch size={16} color={colors.primary} />
                    : <PanelsTopLeft size={16} color={colors.mutedForeground} />}
                  <Text numberOfLines={1} className="flex-1 text-sm text-muted-foreground">{workspace.label}</Text>
                </Pressable>
                {children.map((worktree) => (
                  <Pressable
                    key={worktree.id}
                    onPress={() => openWorkspace(profile.id, worktree)}
                    className="ml-14 mr-4 mb-1 flex-row items-center gap-2 rounded-lg border-l border-border py-2 pl-3 pr-2 active:bg-muted"
                  >
                    <GitBranch size={16} color={colors.primary} />
                    <Text numberOfLines={1} className="flex-1 text-sm text-muted-foreground">{worktree.label}</Text>
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
        ))}
        <Pressable onPress={() => router.push('/(drawer)/connections/new')} className="mx-5 mt-3 flex-row items-center gap-3 rounded-xl border border-dashed border-border px-3 py-3">
          <Plus size={18} color={colors.primary} /><Text className="font-medium text-foreground">{t('connections.add')}</Text>
        </Pressable>
        <View className="flex-1" />
        <DrawerItem
          label={t('common.settings')}
          icon={({ size }) => <Settings2 size={size} color={colors.mutedForeground} />}
          onPress={() => router.push('/(drawer)/settings')}
          labelStyle={{ color: colors.foreground }}
        />
      </View>
    </DrawerContentScrollView>
  );
}
