import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { ThemeMode, ThemeName } from '@/theme/palettes';
import type { NotificationMode } from '@/features/notifications/types';

export type TerminalShortcut = { id: string; label: string; sequence: string };

type PreferencesState = {
  hydrated: boolean;
  hasCompletedOnboarding: boolean;
  language: 'pt-BR' | 'en';
  themeName: ThemeName;
  themeMode: ThemeMode;
  notificationMode: NotificationMode;
  wakeLockEnabled: boolean;
  terminalRenderer: 'xterm' | 'native';
  terminalFontSize: number;
  terminalShortcuts: TerminalShortcut[];
  setHydrated: (hydrated: boolean) => void;
  setLanguage: (language: 'pt-BR' | 'en') => void;
  setTheme: (name: ThemeName) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setNotificationMode: (mode: NotificationMode) => void;
  setWakeLockEnabled: (enabled: boolean) => void;
  setTerminalRenderer: (renderer: 'xterm' | 'native') => void;
  setTerminalFontSize: (fontSize: number) => void;
  addTerminalShortcut: (shortcut: TerminalShortcut) => void;
  removeTerminalShortcut: (id: string) => void;
  completeOnboarding: () => void;
};

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      hydrated: false,
      hasCompletedOnboarding: false,
      language: 'pt-BR',
      themeName: 'catppuccin',
      themeMode: 'system',
      notificationMode: 'disabled',
      wakeLockEnabled: false,
      terminalRenderer: 'xterm',
      terminalFontSize: 14,
      terminalShortcuts: [],
      setHydrated: (hydrated) => set({ hydrated }),
      setLanguage: (language) => set({ language }),
      setTheme: (themeName) => set({ themeName }),
      setThemeMode: (themeMode) => set({ themeMode }),
      setNotificationMode: (notificationMode) => set({ notificationMode }),
      setWakeLockEnabled: (wakeLockEnabled) => set({ wakeLockEnabled }),
      setTerminalRenderer: (terminalRenderer) => set({ terminalRenderer }),
      setTerminalFontSize: (terminalFontSize) => set({ terminalFontSize: Math.max(9, Math.min(24, Math.round(terminalFontSize))) }),
      addTerminalShortcut: (shortcut) => set((state) => ({
        terminalShortcuts: [...state.terminalShortcuts.filter((item) => item.id !== shortcut.id), shortcut].slice(-16),
      })),
      removeTerminalShortcut: (id) => set((state) => ({ terminalShortcuts: state.terminalShortcuts.filter((item) => item.id !== id) })),
      completeOnboarding: () => set({ hasCompletedOnboarding: true }),
    }),
    {
      name: 'herdr.preferences.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        hasCompletedOnboarding: state.hasCompletedOnboarding,
        language: state.language,
        themeName: state.themeName,
        themeMode: state.themeMode,
        notificationMode: state.notificationMode,
        wakeLockEnabled: state.wakeLockEnabled,
        terminalRenderer: state.terminalRenderer,
        terminalFontSize: state.terminalFontSize,
        terminalShortcuts: state.terminalShortcuts,
      }),
      onRehydrateStorage: () => (state) => state?.setHydrated(true),
    },
  ),
);
