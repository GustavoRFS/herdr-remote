const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const manifest = fs.readFileSync(path.join(root, 'host-notifications', 'herdr-plugin.toml'), 'utf8');
const source = fs.readFileSync(path.join(root, 'host-notifications', 'index.js'), 'utf8');
const output = `export const notificationPluginVersion = '0.1.0';\nexport const notificationPluginFiles = ${JSON.stringify({ 'herdr-plugin.toml': manifest, 'index.js': source })} as const;\n`;
fs.writeFileSync(path.join(root, 'src', 'features', 'notifications', 'pluginBundle.generated.ts'), output);
