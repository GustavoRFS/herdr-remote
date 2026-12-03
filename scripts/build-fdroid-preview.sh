#!/usr/bin/env sh
set -eu
export APP_FLAVOR=fdroid
node "$(dirname "$0")/configure-flavor.cjs"
node "$(dirname "$0")/generate-xterm-web-bundle.cjs"
exec npx eas-cli build --platform android --profile fdroid-preview "$@"
