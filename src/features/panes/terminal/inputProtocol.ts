export type TerminalInputAction = { type: 'text'; value: string } | { type: 'key'; value: string };

const controlKeys: Record<string, string> = {
  '\u0003': 'ctrl+c',
  '\u0004': 'ctrl+d',
  '\u001a': 'ctrl+z',
  '\u0001': 'ctrl+a',
  '\u0005': 'ctrl+e',
  '\u0017': 'ctrl+w',
  '\u001b[A': 'up',
  '\u001b[B': 'down',
  '\u001b[C': 'right',
  '\u001b[D': 'left',
  '\u001b[H': 'home',
  '\u001b[F': 'end',
  '\u001b[3~': 'delete',
  '\u001b[5~': 'pageup',
  '\u001b[6~': 'pagedown',
  '\u001b[Z': 'shift+tab',
};

const knownSequences = Object.keys(controlKeys).sort((a, b) => b.length - a.length);

export function parseTerminalInput(input: string): TerminalInputAction[] {
  const actions: TerminalInputAction[] = [];
  let text = '';
  const flushText = () => {
    if (!text) return;
    actions.push({ type: 'text', value: text });
    text = '';
  };

  for (let index = 0; index < input.length;) {
    const match = knownSequences.find((sequence) => input.startsWith(sequence, index));
    if (match) {
      flushText();
      actions.push({ type: 'key', value: controlKeys[match] });
      index += match.length;
      continue;
    }

    const char = input[index];
    if (char === '\r' || char === '\n') {
      flushText();
      actions.push({ type: 'key', value: 'enter' });
      if (char === '\r' && input[index + 1] === '\n') index += 2;
      else index += 1;
    } else if (char === '\t') {
      flushText();
      actions.push({ type: 'key', value: 'tab' });
      index += 1;
    } else if (char === '\u007f' || char === '\b') {
      flushText();
      actions.push({ type: 'key', value: 'backspace' });
      index += 1;
    } else if (char === '\u001b') {
      flushText();
      actions.push({ type: 'key', value: 'esc' });
      index += 1;
    } else if (char < ' ') {
      // Unknown control characters are ignored; they must never become shell text.
      index += 1;
    } else {
      text += char;
      index += 1;
    }
  }
  flushText();
  return actions;
}

export type XtermWebViewMessage =
  | { type: 'input'; data: string }
  | { type: 'focus' }
  | { type: 'ready' | 'resize'; columns: number; rows: number };

export function parseWebViewMessage(raw: string): XtermWebViewMessage | null {
  if (raw.length > 16_384) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const message = value as { type?: unknown; data?: unknown; columns?: unknown; rows?: unknown };
    if (message.type === 'input' && typeof message.data === 'string' && message.data.length <= 8_000) {
      return { type: 'input', data: message.data };
    }
    if (message.type === 'focus') return { type: 'focus' };
    if ((message.type === 'ready' || message.type === 'resize')
      && typeof message.columns === 'number' && Number.isInteger(message.columns)
      && typeof message.rows === 'number' && Number.isInteger(message.rows)
      && (message.columns as number) > 0 && (message.rows as number) > 0) {
      return { type: message.type, columns: message.columns as number, rows: message.rows as number };
    }
    return null;
  } catch {
    return null;
  }
}
