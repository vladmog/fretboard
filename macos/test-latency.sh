#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p macos/build/module-cache
swiftc -O -module-cache-path "$PWD/macos/build/module-cache" macos/Sources/Pitch.swift macos/Sources/InputAnalysis.swift macos/Tests/Latency/main.swift -o macos/build/latency-tests
macos/build/latency-tests
