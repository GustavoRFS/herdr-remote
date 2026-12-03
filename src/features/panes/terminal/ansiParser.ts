/*
 * SGR and malformed-control handling are ported from the terminal parser in
 * mobile-flutter-ssh/app/lib/ui/render/terminal/ansi.dart.
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { columnsOf } from './unicodeCellWidth';
import type { TerminalColorSet } from './terminalColors';

export type AnsiStyle = {
  foreground?: string;
  background?: string;
  bold: boolean;
  dim: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
};

export type AnsiRun = { text: string; columns: number; style: AnsiStyle };
export type AnsiLine = { runs: AnsiRun[]; columns: number; hasText: boolean };
export type AnsiFrame = { lines: AnsiLine[]; columns: number; rows: number };

type SgrState = {
  foreground?: string;
  background?: string;
  bold: boolean;
  dim: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  inverse: boolean;
};

const initialState = (): SgrState => ({ bold: false, dim: false, italic: false, underline: false, strike: false, inverse: false });

export function parseAnsiFrame(text: string, columns: number, rows: number, colors: TerminalColorSet): AnsiFrame {
  const width = Math.max(1, Math.min(1000, Math.floor(columns)));
  const height = Math.max(1, Math.min(500, Math.floor(rows)));
  const state = initialState();
  const sourceLines = text.split('\n');
  if (text.endsWith('\n')) sourceLines.pop();
  const lines: AnsiLine[] = [];
  for (const raw of sourceLines.slice(0, height)) {
    const lineText = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    lines.push(parseLine(lineText, state, colors));
  }
  while (lines.length < height) lines.push({ runs: [], columns: 0, hasText: false });
  return { lines, columns: width, rows: height };
}

function parseLine(text: string, state: SgrState, colors: TerminalColorSet): AnsiLine {
  const runs: AnsiRun[] = [];
  let hasText = false;
  let carriageReturn = false;
  let index = 0;

  const add = (value: string) => {
    if (!value) return;
    if (carriageReturn) {
      runs.length = 0;
      carriageReturn = false;
    }
    hasText = true;
    const foreground = state.inverse ? state.background ?? colors.background : state.foreground;
    const background = state.inverse ? state.foreground ?? colors.foreground : state.background;
    const style: AnsiStyle = { foreground, background, bold: state.bold, dim: state.dim, italic: state.italic, underline: state.underline, strike: state.strike };
    const previous = runs[runs.length - 1];
    if (previous && sameStyle(previous.style, style)) {
      previous.text += value;
      previous.columns += columnsOf(value);
    } else runs.push({ text: value, columns: columnsOf(value), style });
  };

  while (index < text.length) {
    const code = text.charCodeAt(index);
    if (code === 0x1b) {
      const result = skipEscape(text, index + 1, state, colors);
      index = result.next;
      continue;
    }
    if (code === 0x0d) {
      carriageReturn = true;
      index += 1;
      continue;
    }
    if (code === 0x09) {
      add(' ');
      index += 1;
      continue;
    }
    if (code < 0x20 || code === 0x7f) {
      index += 1;
      continue;
    }
    const point = text.codePointAt(index) ?? code;
    const char = String.fromCodePoint(point);
    add(char);
    index += char.length;
  }

  trimPadding(runs);
  return { runs, columns: runs.reduce((sum, run) => sum + run.columns, 0), hasText };
}

function skipEscape(text: string, afterEscape: number, state: SgrState, colors: TerminalColorSet) {
  if (afterEscape >= text.length) return { next: text.length };
  const kind = text.charCodeAt(afterEscape);
  if (kind === 0x5b) return skipCsi(text, afterEscape + 1, state, colors);
  if (kind === 0x5d || kind === 0x50 || kind === 0x58 || kind === 0x5e || kind === 0x5f) {
    for (let index = afterEscape + 1; index < text.length; index += 1) {
      const code = text.charCodeAt(index);
      if (code === 0x07) return { next: index + 1 };
      if (code === 0x1b && text.charCodeAt(index + 1) === 0x5c) return { next: index + 2 };
    }
    return { next: text.length };
  }
  if (kind >= 0x20 && kind <= 0x2f) {
    let index = afterEscape + 1;
    while (index < text.length && text.charCodeAt(index) >= 0x20 && text.charCodeAt(index) <= 0x2f) index += 1;
    return { next: index < text.length && text.charCodeAt(index) >= 0x30 && text.charCodeAt(index) <= 0x7e ? index + 1 : index };
  }
  return { next: kind >= 0x30 && kind <= 0x7e ? afterEscape + 1 : afterEscape };
}

function skipCsi(text: string, start: number, state: SgrState, colors: TerminalColorSet) {
  let index = start;
  while (index < text.length && text.charCodeAt(index) >= 0x30 && text.charCodeAt(index) <= 0x3f) index += 1;
  const paramsEnd = index;
  while (index < text.length && text.charCodeAt(index) >= 0x20 && text.charCodeAt(index) <= 0x2f) index += 1;
  if (index >= text.length) return { next: text.length };
  const final = text.charCodeAt(index);
  if (final < 0x40 || final > 0x7e) return { next: index };
  if (final === 0x6d && index === paramsEnd) applySgr(text.slice(start, paramsEnd), state, colors);
  return { next: index + 1 };
}

function applySgr(params: string, state: SgrState, colors: TerminalColorSet) {
  const values: number[] = [];
  const subparameter: boolean[] = [];
  let value = -1;
  let sub = false;
  for (const char of params) {
    const code = char.charCodeAt(0);
    if (code >= 0x30 && code <= 0x39) value = value < 0 ? code - 0x30 : Math.min(value * 10 + code - 0x30, 100_000);
    else if (code === 0x3b || code === 0x3a) {
      values.push(Math.max(value, 0));
      subparameter.push(sub);
      value = -1;
      sub = code === 0x3a;
    } else return;
  }
  values.push(Math.max(value, 0));
  subparameter.push(sub);

  for (let cursor = 0; cursor < values.length;) {
    const code = values[cursor];
    let end = cursor + 1;
    while (end < values.length && subparameter[end]) end += 1;
    if (code === 38 || code === 48) {
      if (end === cursor + 1) {
        const mode = values[cursor + 1] ?? -1;
        end = Math.min(cursor + 2 + (mode === 5 ? 1 : mode === 2 ? 3 : 0), values.length);
      }
      const color = extendedColor(values, cursor + 1, end, colors);
      if (color) {
        if (code === 38) state.foreground = color;
        else state.background = color;
      }
    } else {
      switch (code) {
        case 0:
          state.foreground = undefined;
          state.background = undefined;
          state.bold = false;
          state.dim = false;
          state.italic = false;
          state.underline = false;
          state.strike = false;
          state.inverse = false;
          break;
        case 1: state.bold = true; break;
        case 2: state.dim = true; break;
        case 3: state.italic = true; break;
        case 4: state.underline = !(end > cursor + 1 && values[cursor + 1] === 0); break;
        case 7: state.inverse = true; break;
        case 9: state.strike = true; break;
        case 22: state.bold = false; state.dim = false; break;
        case 23: state.italic = false; break;
        case 24: state.underline = false; break;
        case 27: state.inverse = false; break;
        case 29: state.strike = false; break;
        case 39: state.foreground = undefined; break;
        case 49: state.background = undefined; break;
        default:
          if (code >= 30 && code <= 37) state.foreground = colors.ansi[code - 30];
          else if (code >= 90 && code <= 97) state.foreground = colors.ansi[code - 90 + 8];
          else if (code >= 40 && code <= 47) state.background = colors.ansi[code - 40];
          else if (code >= 100 && code <= 107) state.background = colors.ansi[code - 100 + 8];
      }
    }
    cursor = end;
  }
}

function extendedColor(values: number[], from: number, to: number, colors: TerminalColorSet): string | undefined {
  if (from >= to) return undefined;
  const args = to - from - 1;
  if (values[from] === 5) return args >= 1 && values[from + 1] <= 255 ? xterm256(values[from + 1], colors) : undefined;
  if (values[from] === 2) {
    if (args < 3) return undefined;
    const offset = args >= 4 ? from + 2 : from + 1;
    const rgb = values.slice(offset, offset + 3);
    if (rgb.length < 3 || rgb.some((channel) => channel > 255)) return undefined;
    return `#${rgb.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
  }
  return undefined;
}

function xterm256(index: number, colors: TerminalColorSet) {
  if (index < 16) return colors.ansi[index];
  if (index < 232) {
    const cube = index - 16;
    const channel = (level: number) => level === 0 ? 0 : 55 + level * 40;
    return `#${[channel(Math.floor(cube / 36)), channel(Math.floor(cube / 6) % 6), channel(cube % 6)].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
  }
  const gray = 8 + (index - 232) * 10;
  return `#${gray.toString(16).padStart(2, '0').repeat(3)}`;
}

function sameStyle(a: AnsiStyle, b: AnsiStyle) {
  return a.foreground === b.foreground && a.background === b.background && a.bold === b.bold && a.dim === b.dim && a.italic === b.italic && a.underline === b.underline && a.strike === b.strike;
}

function trimPadding(runs: AnsiRun[]) {
  while (runs.length) {
    const last = runs[runs.length - 1];
    if (last.style.background || last.style.underline || last.style.strike) return;
    const trimmed = last.text.replace(/ +$/u, '');
    if (trimmed.length === last.text.length) return;
    if (trimmed) {
      last.text = trimmed;
      last.columns = columnsOf(trimmed);
      return;
    }
    runs.pop();
  }
}
