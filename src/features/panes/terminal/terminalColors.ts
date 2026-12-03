import type { Palette } from '@/theme/palettes';

export type TerminalColorSet = {
  background: string;
  foreground: string;
  ansi: readonly string[];
  xterm: Record<string, string>;
};

type TerminalPaletteInput = Pick<Palette, 'background' | 'foreground' | 'muted' | 'mutedForeground' | 'primary' | 'accent' | 'destructive' | 'success' | 'warning'>;

function mix(first: string, second: string, amount: number) {
  const a = first.slice(1);
  const b = second.slice(1);
  const channels = [0, 2, 4].map((offset) => Math.round(
    Number.parseInt(a.slice(offset, offset + 2), 16) * (1 - amount) + Number.parseInt(b.slice(offset, offset + 2), 16) * amount,
  ));
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

export function createTerminalColors(palette: TerminalPaletteInput): TerminalColorSet {
  const normal = [
    mix(palette.background, palette.mutedForeground, 0.45),
    palette.destructive,
    palette.success,
    palette.warning,
    palette.primary,
    palette.accent,
    mix(palette.primary, palette.accent, 0.5),
    palette.foreground,
  ];
  const bright = normal.map((color) => mix(color, '#ffffff', 0.18));
  bright[0] = palette.mutedForeground;
  bright[7] = mix(palette.foreground, '#ffffff', 0.08);
  const ansi = [...normal, ...bright];
  const xterm: Record<string, string> = {
    background: palette.background,
    foreground: palette.foreground,
    cursor: palette.primary,
    cursorAccent: palette.background,
    selectionBackground: `${palette.primary}66`,
  };
  const names = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];
  names.forEach((name, index) => {
    xterm[name] = ansi[index];
    xterm[`bright${name[0].toUpperCase()}${name.slice(1)}`] = ansi[index + 8];
  });
  return { background: palette.background, foreground: palette.foreground, ansi, xterm };
}

export const defaultTerminalColors = createTerminalColors({
  background: '#181825', foreground: '#cdd6f4', muted: '#313244', mutedForeground: '#a6adc8',
  primary: '#89b4fa', accent: '#cba6f7', destructive: '#f38ba8', success: '#a6e3a1', warning: '#f9e2af',
});
