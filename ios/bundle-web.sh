#!/bin/bash
set -euo pipefail
REPO_ROOT="$(cd "$SRCROOT/.." && pwd)"
WEB_DEST="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/web"
mkdir -p "$WEB_DEST"
# Copy the shared source on every build; do not maintain a divergent iPhone copy.
rsync -a --delete "$REPO_ROOT/static/" "$WEB_DEST/static/"
cp "$REPO_ROOT/index.html" "$WEB_DEST/index.html"
cp "$REPO_ROOT/macos/vendor/Tone.js" "$WEB_DEST/Tone.js"
cp "$REPO_ROOT/macos/vendor/Tone-LICENSE.md" "$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/"
sed -i '' 's|https://cdn.jsdelivr.net/npm/tone/build/Tone.js|Tone.js|' "$WEB_DEST/index.html"
# Reuse the same real-WebKit game/input smoke script as the desktop app.
python3 - "$REPO_ROOT/macos/Sources/SmokeTest.swift" "$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/smoke.js" <<'PY'
import sys
s=open(sys.argv[1]).read().split('let script = #"""',1)[1].split('"""',1)[0]
open(sys.argv[2],'w').write(s.strip())
PY
