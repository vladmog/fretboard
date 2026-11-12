#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
APP="$PWD/macos/build/Fretboard.app"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/web" macos/build/module-cache
swiftc -O -swift-version 5 -target "$(uname -m)-apple-macosx14.0" -module-cache-path "$PWD/macos/build/module-cache" macos/Sources/*.swift -o "$APP/Contents/MacOS/Fretboard"
cp macos/Info.plist "$APP/Contents/Info.plist"
cp index.html "$APP/Contents/Resources/web/index.html"
cp -R static "$APP/Contents/Resources/web/"
cp macos/vendor/Tone.js "$APP/Contents/Resources/web/Tone.js"
cp macos/vendor/Tone-LICENSE.md "$APP/Contents/Resources/"
# Only the packaged copy changes; Flask and GitHub Pages retain their CDN entry.
sed -i '' 's|https://cdn.jsdelivr.net/npm/tone/build/Tone.js|Tone.js|' "$APP/Contents/Resources/web/index.html"
codesign --force --sign - "$APP"
printf 'Built %s\nLaunch: open "%s"\n' "$APP" "$APP"
