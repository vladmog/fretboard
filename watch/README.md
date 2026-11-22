# Fretboard Watch prototype

Standalone, tap-only SwiftUI app for watchOS 10 or later. Open `watch/FretboardWatch.xcodeproj`, choose the **FretboardWatch** scheme and a Watch simulator, then Run. For a physical watch, choose the paired watch as the destination and use your development signing team. The 40 mm Series 6 is the intended small-screen target; the initial visual check uses a 40 mm simulator, not physical hardware.

Included:
- Intervals: tap the note above the given root by the displayed interval.
- Chords: enter root, third, fifth, then seventh where applicable.
- Degree patterns: count letter names (D, 1–3–5 means D–F–A, without scale accidentals).
- Chromatic circle, optional circle of fifths, persistent accepted-note highlights, haptic feedback, and automatic next questions.

This prototype runs independently. It does not yet sync phone settings or results, play audio, accept voice, or include all phone game options. Actual touch accuracy and haptics require testing on the watch.

The build runs `export-questions.mjs` using Node to derive its bundled question bank from the existing shared music theory and its displayed version from `APP_VERSION`. Generated resources are committed so the bank is reviewable. Node must be installed on the build Mac.

Native grading check:

```sh
node watch/export-questions.mjs
swiftc watch/Sources/PracticeRound.swift watch/Tests/main.swift -o /tmp/watch-round-tests
/tmp/watch-round-tests watch/Resources/questions.json
```

Debug simulator launch arguments `--preview-circle --preview-partial` open a deterministic C-major example with the first note accepted for layout inspection. These arguments are excluded from Release builds.
