export type ThemeName =
  | 'catppuccin' | 'catppuccin-latte' | 'tokyo-night' | 'tokyo-night-day'
  | 'dracula' | 'nord' | 'gruvbox' | 'gruvbox-light' | 'one-dark' | 'one-light'
  | 'rose-pine' | 'rose-pine-dawn' | 'vesper';
export type ThemeMode = 'system' | 'light' | 'dark';

export type Palette = {
  background: string;
  foreground: string;
  card: string;
  muted: string;
  mutedForeground: string;
  border: string;
  primary: string;
  primaryForeground: string;
  accent: string;
  destructive: string;
  success: string;
  warning: string;
};

// Color values are adapted from the built-in palettes in the Apache-2.0 Herdr TUI.
export const palettes: Record<ThemeName, Palette> = {
  catppuccin: { background: '#181825', foreground: '#cdd6f4', card: '#1e1e2e', muted: '#313244', mutedForeground: '#a6adc8', border: '#45475a', primary: '#89b4fa', primaryForeground: '#181825', accent: '#cba6f7', destructive: '#f38ba8', success: '#a6e3a1', warning: '#f9e2af' },
  'catppuccin-latte': { background: '#eff1f5', foreground: '#4c4f69', card: '#e6e9ef', muted: '#ccd0da', mutedForeground: '#6c6f85', border: '#bcc0cc', primary: '#1e66f5', primaryForeground: '#eff1f5', accent: '#8839ef', destructive: '#d20f39', success: '#40a02b', warning: '#df8e1d' },
  'tokyo-night': { background: '#1a1b26', foreground: '#c0caf5', card: '#232636', muted: '#24283b', mutedForeground: '#a9b1d6', border: '#414868', primary: '#7aa2f7', primaryForeground: '#1a1b26', accent: '#bb9af7', destructive: '#f7768e', success: '#9ece6a', warning: '#e0af68' },
  'tokyo-night-day': { background: '#e1e2e7', foreground: '#3760bf', card: '#d2d3da', muted: '#c4c8da', mutedForeground: '#6172b0', border: '#a8aecb', primary: '#2e7de9', primaryForeground: '#ffffff', accent: '#7847bd', destructive: '#f52a65', success: '#587539', warning: '#8c6c3e' },
  dracula: { background: '#282a36', foreground: '#f8f8f2', card: '#373c52', muted: '#44475a', mutedForeground: '#d2d2dc', border: '#6272a4', primary: '#bd93f9', primaryForeground: '#282a36', accent: '#ff79c6', destructive: '#ff5555', success: '#50fa7b', warning: '#f1fa8c' },
  nord: { background: '#2e3440', foreground: '#eceff4', card: '#434c5e', muted: '#3b4252', mutedForeground: '#d8dee9', border: '#4c566a', primary: '#88c0d0', primaryForeground: '#2e3440', accent: '#b48ead', destructive: '#bf616a', success: '#a3be8c', warning: '#ebcb8b' },
  gruvbox: { background: '#282828', foreground: '#ebdbb2', card: '#323130', muted: '#3c3836', mutedForeground: '#d5c4a1', border: '#504945', primary: '#d79921', primaryForeground: '#282828', accent: '#d3869b', destructive: '#fb4934', success: '#b8bb26', warning: '#fabd2f' },
  'gruvbox-light': { background: '#fbf1c7', foreground: '#3c3836', card: '#f2e5bc', muted: '#ebdbb2', mutedForeground: '#504945', border: '#d5c4a1', primary: '#076678', primaryForeground: '#fbf1c7', accent: '#8f3f71', destructive: '#9d0006', success: '#79740e', warning: '#b57614' },
  'one-dark': { background: '#282c34', foreground: '#abb2bf', card: '#313640', muted: '#2c313a', mutedForeground: '#969ca8', border: '#3e4451', primary: '#61afef', primaryForeground: '#282c34', accent: '#c678dd', destructive: '#e06c75', success: '#98c379', warning: '#e5c07b' },
  'one-light': { background: '#fafafa', foreground: '#383a42', card: '#d8dbe2', muted: '#f0f0f1', mutedForeground: '#696b77', border: '#e5e5e6', primary: '#4078f2', primaryForeground: '#ffffff', accent: '#a626a4', destructive: '#e45649', success: '#50a14f', warning: '#c18401' },
  'rose-pine': { background: '#191724', foreground: '#e0def4', card: '#26233a', muted: '#1f1d2e', mutedForeground: '#c8c5dc', border: '#3e3a58', primary: '#c4a7e7', primaryForeground: '#191724', accent: '#ebbcba', destructive: '#eb6f92', success: '#31748f', warning: '#f6c177' },
  'rose-pine-dawn': { background: '#faf4ed', foreground: '#464261', card: '#e3d9cf', muted: '#f2e9e1', mutedForeground: '#797593', border: '#d7c9bc', primary: '#907aa9', primaryForeground: '#faf4ed', accent: '#d7827e', destructive: '#b4637a', success: '#286983', warning: '#ea9d34' },
  vesper: { background: '#1a1a1a', foreground: '#ffffff', card: '#101010', muted: '#232323', mutedForeground: '#a0a0a0', border: '#404040', primary: '#ffc799', primaryForeground: '#1a1a1a', accent: '#ffd1a8', destructive: '#ff8080', success: '#99ffe4', warning: '#ffc799' },
};

export const themeOptions: { name: ThemeName; label: string; mode: 'light' | 'dark' }[] = [
  { name: 'catppuccin', label: 'Catppuccin Mocha', mode: 'dark' },
  { name: 'catppuccin-latte', label: 'Catppuccin Latte', mode: 'light' },
  { name: 'tokyo-night', label: 'Tokyo Night', mode: 'dark' },
  { name: 'tokyo-night-day', label: 'Tokyo Night Day', mode: 'light' },
  { name: 'dracula', label: 'Dracula', mode: 'dark' },
  { name: 'nord', label: 'Nord', mode: 'dark' },
  { name: 'gruvbox', label: 'Gruvbox Dark', mode: 'dark' },
  { name: 'gruvbox-light', label: 'Gruvbox Light', mode: 'light' },
  { name: 'one-dark', label: 'One Dark', mode: 'dark' },
  { name: 'one-light', label: 'One Light', mode: 'light' },
  { name: 'rose-pine', label: 'Rosé Pine', mode: 'dark' },
  { name: 'rose-pine-dawn', label: 'Rosé Pine Dawn', mode: 'light' },
  { name: 'vesper', label: 'Vesper', mode: 'dark' },
];

export function toCssRgb(hex: string): string {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((index) => Number.parseInt(value.slice(index, index + 2), 16)).join(' ');
}
