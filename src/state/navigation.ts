import { create } from 'zustand';

type NavigationState = {
  connectionId?: string;
  workspaceId?: string;
  tabId?: string;
  paneId?: string;
  selectConnection: (connectionId: string) => void;
  selectWorkspace: (workspaceId?: string) => void;
  selectTab: (tabId?: string) => void;
  selectPane: (paneId?: string) => void;
};

export const useNavigationStore = create<NavigationState>((set) => ({
  connectionId: undefined,
  workspaceId: undefined,
  tabId: undefined,
  paneId: undefined,
  selectConnection: (connectionId) => set({ connectionId, workspaceId: undefined, tabId: undefined, paneId: undefined }),
  selectWorkspace: (workspaceId) => set({ workspaceId, tabId: undefined, paneId: undefined }),
  selectTab: (tabId) => set({ tabId, paneId: undefined }),
  selectPane: (paneId) => set({ paneId }),
}));
