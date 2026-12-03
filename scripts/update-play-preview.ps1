param([string]$Message = 'Terminal renderer: xterm WebView preview')
$ErrorActionPreference = 'Stop'
$env:APP_FLAVOR = 'play'
$env:CI = '1'
node (Join-Path $PSScriptRoot 'configure-flavor.cjs')
if ($LASTEXITCODE -ne 0) { throw 'Failed to configure Play flavor.' }
node (Join-Path $PSScriptRoot 'generate-xterm-web-bundle.cjs')
if ($LASTEXITCODE -ne 0) { throw 'Failed to bundle xterm assets.' }
npx eas-cli update --channel preview --platform android --message $Message --environment preview @args
