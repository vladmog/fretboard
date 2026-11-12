# Fretboard for Mac — audio practice

A native Swift/AppKit app with all 17 Fretboard modes and clean instrument pitch detection. No camera, plugin hosting, or instrument monitoring is included.

## Build and launch

Requires macOS 14+ and Apple Command Line Tools.

```sh
./macos/build.sh
open macos/build/Fretboard.app
```

## Setup

Move the pointer to the right edge of the app to reveal audio controls. They stay open while you use them and hide when you move away, without resizing the game.

Connect your instrument through iRig, select its input and channel, and click **Start audio**. Grant Microphone access when prompted; macOS uses that permission for audio interfaces too. Stop audio before changing inputs or channels.

Use your standalone amp app for instrument sound. Fretboard only analyzes the clean input; game sounds use the macOS system output.

## Instrument answers

Choose **Bass** for standard four-string E1/A1/D2/G2, or **Guitar** for standard
six-string E2/A2/D3/G3/B3/E4. Alternate tunings and five-string game layouts are not
implemented. The detector itself covers down to B0.

Play one clean note at a time. The readout shows sounding note, octave, cents,
frequency and pitch confidence. Raise input gain or lower the background-noise threshold if quiet
notes do not register; the gate updates live as you move its slider. Avoid clipping. YIN
analysis uses roughly 140–185 ms of audio and three stable frames, so note answers
normally take about 200–300 ms plus device-dependent overhead.

A sustained note submits once. Mute briefly (roughly 130 ms) before repeating the
same note. After answering, **any fresh note advances**; that pluck is consumed
for navigation and does not also answer the new question. The Next button remains.

Pitch cannot distinguish identical notes played on different strings. **Auto**
resolves only pitches with one available position in frets 0–15. For position
games, select the string you are actually playing. String 1 is highest-pitched.
Changing that selection does not invent a fingering or infer it from the target.

| Games | Played answer |
| --- | --- |
| Interval Training, Blind Interval Training, Chromatic Circle Drills, Note ID | Play the answer pitch class; builders accept one note per step. |
| Interval ID | Encode intervals from C: C = unison, C♯ = minor second, … B = major seventh. |
| Note Locator, Interval Locator | Each pluck reveals one still-unfound matching matrix cell; interval labels use C as above. |
| Nearest note | Play the nearest note in the correct octave; select the played string if needed to resolve its position. |
| Note in a box, Note on a string | Select the actual played string and play in the required area. |
| Fretboard Drills | Play the marked note on your selected instrument; distance-limited practice and circle settings match the web app. |
| Scale Degree Counting | Play the natural note for the requested degree. |
| Random | Instrument input follows the selected game each round; saved inclusion settings choose the pool. |
| Ear Training | Play root first, then other chord tones separately. Click Submit chord. Clear starts over. |
| Voice leading | Collect distinct played positions, selecting each string as needed, then Submit chord. Multiple frets on the same string are allowed for arpeggios. |

Chord input is sequential, not polyphonic transcription. Ear Training recognizes
only its enabled chord types. Incomplete or ambiguous chords need correction or
the original on-screen controls. Existing mouse and keyboard controls still work.

## Checks

Run `./macos/test.sh` for pitch and input checks, and `node --test tests/*.test.mjs` for the web suite. Launch the app with `--smoke-test` to exercise all 17 game modes with synthetic input and save interface screenshots. Real input accuracy still needs testing with your instrument.

## Input diagnostics

Choose **Show input monitor** in the audio drawer to keep a separate live display open while playing. The default view gives a plain-language headline, a suggested next action, a simple loudness bar, and separate sound/recognized-note/last-sent steps. Charts and numerical readings are hidden under **Show technical details**. The drawer also shows the current plain-language input status. The monitor shows RMS and peak levels for input channels 1 and 2, the gate threshold, an auto-scaled waveform, recent level history, pitch confidence, tuning offset, stable/held-note status, a sent-note counter, the last submitted note, and the latest game response. Orange lines show the gate; red bars flag near-clipping peaks. A warning distinguishes missing audio buffers from below-gate audio and uncertain pitch. No audio is recorded.

The detector now processes every 512-sample analysis hop even when capture delivers a large block. Notes are mapped to the nearest semitone without the former silent 35-cent rejection. Actual below-gate audio rearms repeated notes; uncertain loud pitch alone does not. These fixes are covered with synthetic input; the monitor is intended to establish which stage fails on your actual instrument.

The plain-language feedback holds a sent note for 1.5 seconds and waits for a changed condition to persist for 0.7 seconds before replacing its headline. Raw meters remain live. Recognized pitch takes precedence over brief raw-level dips; after a sent note, decay is shown as waiting for the next note. The detector closes its listening gate 6 dB below the opening threshold to avoid repeated open/close cycles near that threshold.

## Played notes on the main fretboard

Outside Games, a confirmed input note lights every position that produces its exact pitch and octave within frets 0–15. Pulsing rainbow rings show all matching strings, including notes outside the selected scale or chord. The selected-string control only resolves game answers; the main fretboard deliberately shows all possible locations. Existing scale/chord markers stay underneath. Highlights follow sustained notes, disappear shortly after input fades, clear on stop or mode/instrument changes, and do not play extra audio. Reduced-motion settings use a steady purple ring.
