$ErrorActionPreference = 'Stop'
$env:APP_FLAVOR = 'fdroid'
node (Join-Path $PSScriptRoot 'configure-flavor.cjs')
node (Join-Path $PSScriptRoot 'generate-xterm-web-bundle.cjs')
npx eas-cli build --platform android --profile fdroid-preview @args
