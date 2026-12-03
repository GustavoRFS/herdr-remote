const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { test } = require('node:test');
const ts = require('typescript');

const sourcePath = path.resolve(__dirname, '../src/lib/ssh/commands.ts');
const source = fs.readFileSync(sourcePath, 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const commandModule = { exports: {} };
new Function('require', 'module', 'exports', outputText)(
  createRequire(sourcePath),
  commandModule,
  commandModule.exports,
);

test('layout-get passes the pane id through Herdr’s --pane option', () => {
  assert.deepEqual(
    commandModule.exports.herdrArgs({ kind: 'layout-get', paneId: 'w1:p1' }),
    ['pane', 'layout', '--pane', 'w1:p1'],
  );
});

test('pane-read-frame requests the visible ANSI grid', () => {
  assert.deepEqual(
    commandModule.exports.herdrArgs({ kind: 'pane-read-frame', paneId: 'w1:p1' }),
    ['pane', 'read', 'w1:p1', '--source', 'visible', '--format', 'ansi'],
  );
});
