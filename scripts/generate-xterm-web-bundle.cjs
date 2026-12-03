const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const packageRoot = path.dirname(require.resolve('@xterm/xterm/package.json'));
const js = fs.readFileSync(path.join(packageRoot, 'lib', 'xterm.js'), 'utf8');
const css = fs.readFileSync(path.join(packageRoot, 'css', 'xterm.css'), 'utf8');
const output = `// Generated from the MIT-licensed @xterm/xterm package. Do not edit by hand.\nexport const xtermJs = ${JSON.stringify(js)};\nexport const xtermCss = ${JSON.stringify(css)};\n`;
fs.writeFileSync(path.join(root, 'src', 'features', 'panes', 'terminal', 'xtermAssets.generated.ts'), output);
const licenseDir = path.join(root, 'licenses');
fs.mkdirSync(licenseDir, { recursive: true });
fs.copyFileSync(path.join(packageRoot, 'LICENSE'), path.join(licenseDir, 'xterm.js-MIT.txt'));
