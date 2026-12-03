const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { test } = require('node:test');
const ts = require('typescript');

const terminalDir = path.resolve(__dirname, '../src/features/panes/terminal');
const cache = new Map();
function loadTypeScript(name) {
  const sourcePath = path.resolve(terminalDir, `${name}.ts`);
  if (cache.has(sourcePath)) return cache.get(sourcePath).exports;
  const source = fs.readFileSync(sourcePath, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const moduleValue = { exports: {} };
  cache.set(sourcePath, moduleValue);
  new Function('require', 'module', 'exports', outputText)((specifier) => {
    if (specifier.startsWith('.')) return loadTypeScript(path.basename(specifier));
    return createRequire(sourcePath)(specifier);
  }, moduleValue, moduleValue.exports);
  return moduleValue.exports;
}

const { parseAnsiFrame } = loadTypeScript('ansiParser');
const { defaultTerminalColors } = loadTypeScript('terminalColors');

test('parses SGR foreground, background, bold, reset, and fixed dimensions', () => {
  const parsed = parseAnsiFrame('\u001b[31;1mred\u001b[42m!\u001b[0mplain', 20, 4, defaultTerminalColors);
  assert.equal(parsed.columns, 20);
  assert.equal(parsed.lines.length, 4);
  assert.equal(parsed.lines[0].columns, 9);
  assert.deepEqual(parsed.lines[0].runs.map((run) => [run.text, run.style.foreground, run.style.background, run.style.bold]), [
    ['red', defaultTerminalColors.ansi[1], undefined, true],
    ['!', defaultTerminalColors.ansi[1], defaultTerminalColors.ansi[2], true],
    ['plain', undefined, undefined, false],
  ]);
});

test('parses 256-color and truecolor SGR forms', () => {
  const parsed = parseAnsiFrame('\u001b[38;5;196mred\u001b[48;2;1;2;3m!', 8, 1, defaultTerminalColors);
  assert.equal(parsed.lines[0].runs[0].style.foreground, '#ff0000');
  assert.equal(parsed.lines[0].runs[1].style.background, '#010203');
});

test('resets styles and resolves inverse video against the selected terminal colors', () => {
  const parsed = parseAnsiFrame('\u001b[7mreverse\u001b[27mplain', 16, 1, defaultTerminalColors);
  assert.equal(parsed.lines[0].runs[0].style.foreground, defaultTerminalColors.background);
  assert.equal(parsed.lines[0].runs[0].style.background, defaultTerminalColors.foreground);
  assert.equal(parsed.lines[0].runs[1].style.foreground, undefined);
  assert.equal(parsed.lines[0].runs[1].style.background, undefined);
});

test('handles carriage return, tabs, and Unicode display-cell widths', () => {
  const parsed = parseAnsiFrame('old\rnew\tA界e\u0301😀', 20, 1, defaultTerminalColors);
  assert.equal(parsed.lines[0].runs.map((run) => run.text).join(''), 'new A界e\u0301😀');
  assert.equal(parsed.lines[0].columns, 10);
});

test('drops malformed or truncated control sequences without throwing', () => {
  const parsed = parseAnsiFrame('ok\u001b[31\nnext\u001b]unterminated', 24, 2, defaultTerminalColors);
  assert.equal(parsed.lines[0].runs.map((run) => run.text).join(''), 'ok');
  assert.equal(parsed.lines[1].runs.map((run) => run.text).join(''), 'next');
});
