$ErrorActionPreference = 'Stop'
if (-not $env:FDROID_METADATA_DIR) { throw 'Defina FDROID_METADATA_DIR apontando para o checkout do fdroiddata.' }
$metadata = (Resolve-Path -LiteralPath $env:FDROID_METADATA_DIR).Path
$env:APP_FLAVOR = 'fdroid'
node (Join-Path $PSScriptRoot 'configure-flavor.cjs')
node (Join-Path $PSScriptRoot 'generate-xterm-web-bundle.cjs')
Push-Location $metadata
try { fdroid build dev.herdr.remote --verbose @args } finally { Pop-Location }
