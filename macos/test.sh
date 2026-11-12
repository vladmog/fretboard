#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p macos/build/module-cache
swiftc -O -module-cache-path "$PWD/macos/build/module-cache" macos/Sources/Pitch.swift macos/Sources/InputAnalysis.swift macos/Sources/InputGuidance.swift macos/Sources/PositionInference.swift macos/Tests/main.swift -o macos/build/core-tests
macos/build/core-tests
node --test tests/instrument-answer.test.mjs tests/instrument-advance.test.mjs
