$ErrorActionPreference = 'Stop'
$env:APP_FLAVOR = 'play'
npx eas-cli build --platform android --profile play-preview @args
