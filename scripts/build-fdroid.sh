#!/usr/bin/env sh
set -eu
: "${FDROID_METADATA_DIR:?Set FDROID_METADATA_DIR to your fdroiddata checkout}"
export APP_FLAVOR=fdroid
node "$(dirname "$0")/configure-flavor.cjs"
node "$(dirname "$0")/generate-xterm-web-bundle.cjs"
cd "$FDROID_METADATA_DIR"
exec fdroid build dev.herdr.remote --verbose "$@"
