#!/usr/bin/env sh
set -eu
export APP_FLAVOR=play
exec npx eas-cli build --platform android --profile play-preview "$@"
