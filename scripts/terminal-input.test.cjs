const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');
const { test } = require('node:test');
const ts = require('typescript');

const sourcePath = path.resolve(__dirname, '../src/features/panes/terminal/inputProtocol.ts');
const source = require('node:fs').readFileSync(sourcePath, 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const moduleValue = { exports: {} };
new Function('require', 'module', 'exports', outputText)(createRequire(sourcePath), moduleValue, moduleValue.exports);

test('terminal input preserves printable text and maps shell keys in order', () => {
  assert.deepEqual(moduleValue.exports.parseTerminalInput('ls -la\r\u001b[A\u0003'), [
    { type: 'text', value: 'ls -la' },
    { type: 'key', value: 'enter' },
    { type: 'key', value: 'up' },
    { type: 'key', value: 'ctrl+c' },
  ]);
});

test('terminal input handles multiline paste, tabs, backspace, and ignores unknown controls', () => {
  assert.deepEqual(moduleValue.exports.parseTerminalInput('a\r\nb\t\u007f\u0007c'), [
    { type: 'text', value: 'a' },
    { type: 'key', value: 'enter' },
    { type: 'text', value: 'b' },
    { type: 'key', value: 'tab' },
    { type: 'key', value: 'backspace' },
    { type: 'text', value: 'c' },
  ]);
});

test('webview accepts only bounded input messages', () => {
  assert.equal(moduleValue.exports.parseWebViewMessage('{"type":"input","data":"hello"}'), 'hello');
  assert.equal(moduleValue.exports.parseWebViewMessage('{"type":"frame","data":"hello"}'), null);
  assert.equal(moduleValue.exports.parseWebViewMessage('not json'), null);
  assert.equal(moduleValue.exports.parseWebViewMessage(JSON.stringify({ type: 'input', data: 'x'.repeat(8_001) })), null);
});
