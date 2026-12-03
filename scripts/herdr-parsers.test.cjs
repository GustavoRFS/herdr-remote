const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { test } = require('node:test');
const ts = require('typescript');

function loadTypeScript(relativePath) {
  const sourcePath = path.resolve(__dirname, relativePath);
  const source = fs.readFileSync(sourcePath, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const loadedModule = { exports: {} };
  new Function('require', 'module', 'exports', outputText)(
    createRequire(sourcePath),
    loadedModule,
    loadedModule.exports,
  );
  return loadedModule.exports;
}

const { parsePaneLayout } = loadTypeScript('../src/lib/herdr/parsers.ts');

test('parsePaneLayout unwraps Herdr CLI result.layout responses', () => {
  const layout = {
    area: { height: 40, width: 120, x: 0, y: 0 },
    focused_pane_id: 'w1:p1',
    panes: [{ focused: true, pane_id: 'w1:p1', rect: { height: 40, width: 120, x: 0, y: 0 } }],
    splits: [],
    tab_id: 'w1:t1',
    workspace_id: 'w1',
    zoomed: false,
  };
  const output = JSON.stringify({ id: 'cli:pane:layout', result: { layout, type: 'pane_layout' } });

  assert.deepEqual(parsePaneLayout(output), layout);
});
