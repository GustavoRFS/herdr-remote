const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const packagePath = path.join(root, 'package.json');
const flavor = process.env.APP_FLAVOR === 'fdroid' ? 'fdroid' : 'play';
const developmentBuild = process.env.EAS_BUILD_PROFILE === 'development';
const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
pkg.expo ??= {};
pkg.expo.autolinking ??= {};
pkg.expo.autolinking.android ??= {};
pkg.expo.autolinking.android.exclude = [
  ...(flavor === 'fdroid' ? ['expo-updates', 'expo-notifications'] : []),
  ...(!developmentBuild ? ['expo-dev-client'] : []),
];
fs.writeFileSync(packagePath, `${JSON.stringify(pkg, null, 2)}\n`);
console.log(`Configured native autolinking for ${flavor}.`);
