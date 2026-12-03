#!/usr/bin/env sh
set -eu
export APP_FLAVOR=play
export CI=1
message=${1:-"Terminal renderer: xterm WebView preview"}
if [ "$#" -gt 0 ]; then shift; fi
node "$(dirname "$0")/configure-flavor.cjs"
node "$(dirname "$0")/generate-xterm-web-bundle.cjs"
exec npx eas-cli update --channel preview --platform android --message "$message" --environment preview "$@"
