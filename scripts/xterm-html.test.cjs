const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { test } = require('node:test');
const ts = require('typescript');

const root = path.resolve(__dirname, '../src/features/panes/terminal');
function compile(file, generatedAssets) {
  const sourcePath = path.join(root, file);
  const { outputText } = ts.transpileModule(fs.readFileSync(sourcePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const moduleValue = { exports: {} };
  const localRequire = createRequire(sourcePath);
  new Function('require', 'module', 'exports', outputText)((name) => {
    if (name === './xtermAssets.generated') return generatedAssets;
    return localRequire(name);
  }, moduleValue, moduleValue.exports);
  return moduleValue.exports;
}

const assets = compile('xtermAssets.generated.ts');
const { buildXtermHtml, frameInjection } = compile('xtermHtml.ts', assets);

test('xterm HTML embeds local xterm assets and creates the requested fixed grid', () => {
  const html = buildXtermHtml({
    columns: 93,
    rows: 31,
    fontSize: 15,
    theme: { background: '#181825', foreground: '#cdd6f4', cursor: '#89b4fa', selectionBackground: '#89b4fa66' },
  });
  assert.ok(html.includes(assets.xtermJs.slice(0, 100)));
  assert.ok(html.includes(assets.xtermCss.slice(0, 100)));
  assert.ok(html.includes('cols:config.cols,rows:config.rows'));
  assert.ok(html.includes('"cols":93,"rows":31'));
  assert.ok(html.includes("scrollback:0"));
  assert.ok(html.includes('overflow:auto'));
});

test('frame injection JSON-encodes ANSI text and neutralizes script-closing markup', () => {
  const code = frameInjection('\u001b[31mred</script><img src=x>');
  assert.ok(code.includes('\\u003c/script>'));
  assert.ok(!code.toLowerCase().includes('</script>'));
  assert.ok(code.includes('\\u001b[31mred'));
});
