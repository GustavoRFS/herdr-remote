import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { removeCredential, saveCredential } from '@/features/connections/storage';
import type { ConnectionCredential, ConnectionProfile } from '@/features/connections/types';
import type { HerdrWorkspaceWorktreeInfo } from '@/lib/herdr/types';

export type CachedWorkspace = {
  id: string;
  label: string;
  tabId: string;
  worktree?: HerdrWorkspaceWorktreeInfo | null;
};

type ConnectionState = {
  profiles: ConnectionProfile[];
  workspaceCache: Record<string, CachedWorkspace[]>;
  upsert: (profile: ConnectionProfile, credential: ConnectionCredential) => Promise<void>;
  forget: (id: string) => Promise<void>;
  reorderProfiles: (fromIndex: number, toIndex: number) => void;
  setLastConnected: (id: string, timestamp: number) => void;
  setNotificationPluginPath: (id: string, path?: string) => void;
  setWorkspaceCache: (id: string, items: CachedWorkspace[]) => void;
};

export const useConnectionsStore = create<ConnectionState>()(
  persist(
    (set, get) => ({
      profiles: [],
      workspaceCache: {},
      upsert: async (profile, credential) => {
        await saveCredential(profile.id, credential);
        const profiles = get().profiles.filter((saved) => saved.id !== profile.id);
        set({ profiles: [profile, ...profiles] });
      },
      forget: async (id) => {
        await removeCredential(id);
        const workspaceCache = { ...get().workspaceCache };
        delete workspaceCache[id];
        set({ profiles: get().profiles.filter((profile) => profile.id !== id), workspaceCache });
      },
      reorderProfiles: (fromIndex, toIndex) => set((state) => {
        if (
          fromIndex === toIndex
          || fromIndex < 0
          || toIndex < 0
          || fromIndex >= state.profiles.length
          || toIndex >= state.profiles.length
        ) return state;

        const profiles = [...state.profiles];
        const [profile] = profiles.splice(fromIndex, 1);
        profiles.splice(toIndex, 0, profile);
        return { profiles };
      }),
      setLastConnected: (id, lastConnectedAt) => set({
        profiles: get().profiles.map((profile) => profile.id === id ? { ...profile, lastConnectedAt } : profile),
      }),
      setNotificationPluginPath: (id, notificationPluginPath) => set({
        profiles: get().profiles.map((profile) => profile.id === id ? { ...profile, notificationPluginPath } : profile),
      }),
      setWorkspaceCache: (id, items) => set((state) => ({ workspaceCache: { ...state.workspaceCache, [id]: items } })),
    }),
    {
      name: 'herdr.connections.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ profiles: state.profiles, workspaceCache: state.workspaceCache }),
    },
  ),
);
