import { useQuery } from '@tanstack/react-query';

import { herdrClient } from '@/lib/herdr/HerdrClient';

export const connectionKeys = {
  root: ['herdr'] as const,
  connection: (connectionId: string) => ['herdr', connectionId] as const,
  workspaces: (connectionId: string) => ['herdr', connectionId, 'workspaces'] as const,
  tabs: (connectionId: string, workspaceId: string) => ['herdr', connectionId, 'workspace', workspaceId, 'tabs'] as const,
  panes: (connectionId: string, workspaceId: string) => ['herdr', connectionId, 'workspace', workspaceId, 'panes'] as const,
  layout: (connectionId: string, paneId: string) => ['herdr', connectionId, 'pane', paneId, 'layout'] as const,
  pane: (connectionId: string, paneId: string) => ['herdr', connectionId, 'pane', paneId, 'text'] as const,
  paneFrame: (connectionId: string, paneId: string, columns: number, rows: number) => ['herdr', connectionId, 'pane', paneId, 'frame', columns, rows] as const,
};

export function useConnectionQuery(connectionId: string) {
  return useQuery({ queryKey: connectionKeys.connection(connectionId), queryFn: () => herdrClient.connect(connectionId), retry: false });
}

export function useWorkspacesQuery(connectionId: string, enabled = true) {
  return useQuery({ queryKey: connectionKeys.workspaces(connectionId), queryFn: () => herdrClient.listWorkspaces(connectionId), enabled, refetchInterval: 15_000 });
}

export function useTabsQuery(connectionId: string, workspaceId: string) {
  return useQuery({ queryKey: connectionKeys.tabs(connectionId, workspaceId), queryFn: () => herdrClient.listTabs(connectionId, workspaceId), refetchInterval: 10_000 });
}

export function usePanesQuery(connectionId: string, workspaceId: string) {
  return useQuery({ queryKey: connectionKeys.panes(connectionId, workspaceId), queryFn: () => herdrClient.listPanes(connectionId, workspaceId), refetchInterval: 5_000 });
}

export function usePaneLayoutQuery(connectionId: string, paneId: string) {
  return useQuery({ queryKey: connectionKeys.layout(connectionId, paneId), queryFn: () => herdrClient.getPaneLayout(connectionId, paneId), enabled: Boolean(paneId) });
}

export function usePaneTextQuery(connectionId: string, paneId: string, active = true) {
  return useQuery({ queryKey: connectionKeys.pane(connectionId, paneId), queryFn: () => herdrClient.readPane(connectionId, paneId), enabled: Boolean(paneId) && active, refetchInterval: active ? 2_000 : false });
}

export function usePaneFrameQuery(connectionId: string, paneId: string, columns: number, rows: number, active = true) {
  return useQuery({
    queryKey: connectionKeys.paneFrame(connectionId, paneId, columns, rows),
    queryFn: () => herdrClient.readPaneFrame(connectionId, paneId, columns, rows),
    enabled: Boolean(paneId) && active && columns > 0 && rows > 0,
    refetchInterval: active ? 800 : false,
  });
}
