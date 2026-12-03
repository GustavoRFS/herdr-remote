import { vars } from 'nativewind';
import { Appearance, View } from 'react-native';
import { useEffect, useMemo, useState, type PropsWithChildren } from 'react';

import { usePreferencesStore } from '@/state/preferences';
import { palettes, toCssRgb, type ThemeName } from './palettes';

function normalizedSystemMode(mode: ReturnType<typeof Appearance.getColorScheme>): 'light' | 'dark' {
  return mode === 'light' ? 'light' : 'dark';
}

const pairedTheme: Partial<Record<ThemeName, { light: ThemeName; dark: ThemeName }>> = {
  catppuccin: { light: 'catppuccin-latte', dark: 'catppuccin' },
  'catppuccin-latte': { light: 'catppuccin-latte', dark: 'catppuccin' },
  'tokyo-night': { light: 'tokyo-night-day', dark: 'tokyo-night' },
  'tokyo-night-day': { light: 'tokyo-night-day', dark: 'tokyo-night' },
  gruvbox: { light: 'gruvbox-light', dark: 'gruvbox' },
  'gruvbox-light': { light: 'gruvbox-light', dark: 'gruvbox' },
  'one-dark': { light: 'one-light', dark: 'one-dark' },
  'one-light': { light: 'one-light', dark: 'one-dark' },
  'rose-pine': { light: 'rose-pine-dawn', dark: 'rose-pine' },
  'rose-pine-dawn': { light: 'rose-pine-dawn', dark: 'rose-pine' },
};

export function useAppTheme() {
  const themeName = usePreferencesStore((state) => state.themeName);
  const mode = usePreferencesStore((state) => state.themeMode);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const setMode = usePreferencesStore((state) => state.setThemeMode);
  const [systemMode, setSystemMode] = useState<'light' | 'dark'>(normalizedSystemMode(Appearance.getColorScheme()));

  useEffect(() => {
    const subscription = Appearance.addChangeListener(({ colorScheme }) => setSystemMode(normalizedSystemMode(colorScheme)));
    return () => subscription.remove();
  }, []);

  const effectiveMode = mode === 'system' ? systemMode : mode;
  const resolvedName = pairedTheme[themeName]?.[effectiveMode] ?? themeName;
  return { themeName, mode, colors: palettes[resolvedName], setTheme, setMode };
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const { colors } = useAppTheme();
  const style = useMemo(
    () => vars({
      '--background': toCssRgb(colors.background),
      '--foreground': toCssRgb(colors.foreground),
      '--card': toCssRgb(colors.card),
      '--muted': toCssRgb(colors.muted),
      '--muted-foreground': toCssRgb(colors.mutedForeground),
      '--border': toCssRgb(colors.border),
      '--primary': toCssRgb(colors.primary),
      '--primary-foreground': toCssRgb(colors.primaryForeground),
      '--accent': toCssRgb(colors.accent),
      '--destructive': toCssRgb(colors.destructive),
      '--success': toCssRgb(colors.success),
      '--warning': toCssRgb(colors.warning),
    }),
    [colors],
  );

  return <View className="flex-1 bg-background" style={style}>{children}</View>;
}
