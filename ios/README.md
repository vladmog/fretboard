# Fretboard for iPhone

Development build for iOS 17 or later. The iPhone app bundles the same HTML/CSS/JavaScript as the web and Mac apps. It references the existing Swift pitch detector, input analysis, guidance, position inference, and WebKit host directly; there is no separate copy to keep in sync.

## Open in Xcode

Open `ios/Fretboard.xcodeproj`. Choose the **Fretboard** scheme.

To preview, choose an iPhone simulator in the destination menu and click **Run** (the triangle). Audio controls are available from **Settings → Audio controls**. No Apple Developer membership is needed for the simulator.

## Install on your iPhone 16 Pro

1. In **Xcode → Settings → Apple Accounts**, sign in with your Apple Account.
2. Connect your iPhone to the Mac with a USB data cable. Unlock it and trust the Mac if asked.
3. Click the blue **Fretboard** project in Xcode's sidebar. Select the **Fretboard** target, then **Signing & Capabilities**.
4. Leave **Automatically manage signing** enabled. Choose your Personal Team (or paid developer team). If the bundle identifier is unavailable, change it to a unique identifier you own, such as `com.yourname.fretboard`.
5. Choose your iPhone in Xcode's destination menu. Follow any prompts to enable **Developer Mode** in the phone's **Settings → Privacy & Security**, including the restart/confirmation.
6. Click **Run**. If iOS asks you to trust the developer, follow its instructions in **Settings → General → VPN & Device Management**.
7. Once installed, disconnect the phone from the Mac. Fretboard can now be opened from the phone's Home Screen.

A free Personal Team installation expires after seven days; reinstall from Xcode when needed. TestFlight/App Store distribution requires Apple Developer Program enrollment. No signing team, private credentials, or provisioning profiles are stored in this project.

## Use iRig HD X

1. Connect bass/guitar → iRig HD X → iPhone using the USB-C **data** cable. The phone's USB-C port is now used by iRig, so disconnect the Mac cable first.
2. Open Fretboard and tap **Settings → Audio controls**. Choose **Bass** or **Guitar**.
3. Leave **Input** on **Automatic · prefer USB / iRig**, or refresh inputs and select the interface explicitly. Choose **Channel 1** initially.
4. Tap **Start listening** and allow microphone access. iOS uses that permission for USB audio interfaces too.
5. Check **Listening to:** for the actual input name. Play one string and watch the input meter, recognition guidance, and last-sent note.
6. Tap **Done** and play. General modes show border-only rainbow rings at every exact-pitch location. Games accept notes through the same bridge as the Mac app. Pick the played string when a position game requires it.

Fretboard does not record, amplify, or add effects to instrument input. Game audio follows the system audio route; with iRig connected, use headphones on iRig to hear it. Keep loopback disabled for clean instrument detection. If using the built-in phone microphone, headphones keep game audio from being detected as an answer.

The detector is monophonic: play one note at a time. Mute briefly before repeating a note. The background-noise threshold adjusts live. Disconnects and audio interruptions stop listening; refresh and restart. The app stops capture in the background and does not request background microphone access.

## Scale Chord Builder with instrument input

Choose **Games → Scale Chord Builder**. Given a scale and degree, play the
triad's root, third, then fifth as separate notes, in any octave. A wrong note
restarts the sequence after the red flash. Once complete, a fresh note advances.
In Bass mode, D4 repeats the question without grading it. Circle taps also work.

Add **Scale Chord Builder** to a Gauntlet like any other game. Each step keeps
its own scale/root choices, degree display, colors, and reference-cross settings.
You can repeat it with different configurations in the same saved routine.

## Validation and limits

- Simulator: bundled web modules, all 19 game modes, instrument-event routing, exact-octave rainbow overlays, cleanup, and the displayed version are checked using `--smoke-test` as a launch argument. The report is written to the app's Documents/smoke.json.
- Launch with `--show-audio-controls` to inspect the native audio sheet without starting capture.
- Shared native algorithm tests: `./macos/test.sh`.
- Web suite: `node --test tests/*.test.mjs`.
- A real-device build can be compiled without signing, but installing it on your phone requires your Xcode signing team.
- Simulator checks do **not** establish iRig channel routing, permission behavior, real input accuracy, battery use, or interruption behavior on an actual phone. Those need physical testing.

The shared web resources are copied on every Xcode build by `bundle-web.sh`. The web app still runs directly without a bundler or build step. Update the shared version in `static/js/app/version.js` for app changes, and keep the native Info.plist release version aligned.

Open Settings → Audio controls → Live note monitor to inspect the detected pitch (Heard), last stable note accepted by the detector, and last six accepted notes with octaves. Accepted does not mean the game answer was correct. The monitor has its own page and never overlays the main fretboard. Detection timing is unchanged.

In Find chord and Find scale, start listening and play notes individually. Accepted notes accumulate in the search; repeated notes do not remove them. All matching exact-octave fretboard positions are marked. Use Clear to start a new search.

### Gauntlet
Choose Games → Gauntlet. Add games, set minutes per entry, and use the up/down buttons to choose their order. Repeated entries are allowed. Start gauntlet begins the first game immediately and switches automatically at each time limit, using each entry’s configuration. Tap Settings on a sequence entry to configure that game’s submode and options independently; repeated games can differ. The normal game settings are preserved. The timer pauses in the background and while game settings are open. End shows partial results.

Results show time played, questions presented, questions answered, and correct answers for each segment. Correct uses each game’s unassisted/without-mistakes scoring. An unanswered question at the cutoff stays in the presented total. Unavailable games are marked and skipped. Your sequence and last report are saved locally; Random and Gauntlet cannot be nested inside a Gauntlet.

Gauntlet routines and steps can be named. New steps default to one minute; existing durations are preserved. Save routine stores the current name, ordered steps, durations, and per-step settings. Save as new creates an independent copy. Use the saved-routines picker and Load routine to switch, or New routine to start an empty draft. Draft edits are kept automatically; save again to update a library routine. Step names also appear in the timer and results.

### Hear It, Play It and Phrase Trail
Hear It, Play It shows a reference fretboard note and plays a hidden target within the configured fret and string distances. Answer using clean single-note audio, a fretboard tap, or the chromatic circle. Audio and fretboard taps match the target octave; the circle matches its note name. Replay repeats the target. After a correct answer, the target position becomes the reference for the next round. Use iRig headphones so the phone microphone does not hear the target playback.

Phrase Trail is in the main mode picker. Choose a root to update interval labels and colors without rotating the chromatic circle. Accepted input notes move a highlight straight across the circle to the next pitch, with a briefly visible connecting line. Settings provides Audio controls.

## Experimental locked-screen practice

The working pre-experiment app is committed on `codex/pre-lockscreen-checkpoint`.
Development is isolated on `codex/locked-screen-practice`; neither branch is pushed.
To roll back, switch to the checkpoint branch and Run the same app in Xcode without
uninstalling it. This experiment does not change saved-data formats.

In Settings → Audio controls, enable **Keep listening when locked** before starting
a game. Start listening, enable spoken prompts in game settings, close settings,
and use headphones attached to the iRig. Then lock the phone. The toggle defaults
to off on every launch. Stopping listening, a call, or a device disconnect stops
capture. This uses the real active input stream, not silent playback to keep alive.

The opt-in path uses native speech and a simple synthesized musical tone; it keeps
exact pitches, octave, scheduled note spacing, and the global volume balance, but
not the web synth's pluck/filter/reverb timbre. Existing visual-only prompts are
not converted to speech. Games requiring a visible diagram still need the screen.
Gauntlet keeps timing while background practice is active; normal hidden-page
pausing remains unchanged when the option is off.

The game/scoring engine still runs in WKWebView. Its inactive scheduling policy
is relaxed only for this experiment, which is **not a guarantee** against iOS
background suspension. A native heartbeat checks that the game responds; after
two seconds without a reply, listening stops. Background note events expire
before they can be applied on a later unlock. This branch is a feasibility test,
not a finished native background game engine.

Device acceptance test (not yet verified on a physical iPhone):
1. Start a spoken Interval Training session with iRig and headphones; lock for at
   least five minutes and answer/advance repeatedly, including wrong answers.
2. Check that speech, target notes, scoring, and a timed two-step Gauntlet continue.
3. Unlock and verify there are no delayed answers or extra rounds; compare scores.
4. Repeat with the switch off; listening should stop on lock. Test interruption
   and unplugging the iRig, and verify explicit Start listening is required again.
5. If the heartbeat stops the session, capture that result before attempting a
   native game-engine migration; do not treat the web scheduling policy as proof.

## Guitar-input feedback and replay

Wrong answers buzz, and completed audio-input answers ring a short bell when game
sound is enabled. With Bass selected, play D4 (G string, fret 19) to repeat the
current question. This reserves that exact pitch as a command, including any other
position producing D4; audio alone cannot identify the string. It does not grade
or advance the round. Re-pluck after a brief mute to repeat again.

The error buzz now uses `static/audio/error-buzz.wav` in both web and native
playback. It was rendered from the original Tone.js square-wave error synth;
`tools/render-error-buzz.js` preserves the source parameters. Playback compensates
for the asset’s 4x storage gain, so 100% matches the original web level and the
shared note-volume slider can still boost it.

## Note-detection speed experiment

Development is on `codex/faster-note-detection`; the accepted previous app is on
local `main`. No remote push was made. The shared detector now uses 1024 samples
at approximately 12 kHz, with 128-sample hops, replacing 2048/512. Three stable
readings must agree within 20 cents; silence rearming still needs about 128 ms.
The iPhone requests 512-frame input callbacks (actual size is device-controlled).

Settings → Audio controls → Live note monitor → Share recent input diagnostics
exports roughly the last minute of buffer size, sample rate, processing time,
queue delay, candidate pitch/confidence, gate state, and accepted-note count.
No waveform or audio recording is included. The displayed processing figures
are not end-to-end pluck latency. Start listening, play normally until a delay
or missed note occurs, then share the log. It is not sent automatically.

Run `macos/test-latency.sh` for repeatable synthetic transition and range checks.
Seven harmonic note transitions measured about 244 ms average / 268 ms maximum
before the change and about 105 ms average / 108 ms maximum afterward, with no
spurious accepted pitches in the final version. This measures algorithmic
acceptance using 128-frame simulated input blocks, not real hardware latency.
Live iRig confirmation is still needed; low bass notes inherently require
several vibration cycles, so zero-delay recognition is not a realistic target.

Research informing this experiment:
- YIN's original paper explicitly discusses real-time latency and the errors
  introduced by reducing integration time (section V):
  https://www.ee.columbia.edu/~dpwe/papers/deChevK02-yin.pdf
- CREPE's reference implementation uses 1024-sample frames at 16 kHz (64 ms),
  plus inference; its default centered framing is an offline timestamp convention,
  not evidence of zero real-time delay. Smaller models trade accuracy for compute:
  https://github.com/marl/crepe/blob/master/crepe/core.py
  https://github.com/marl/crepe

Engineering decision: retain YIN for this first measured improvement. Computation
was not the dominant delay in the synthetic baseline. Do not claim CREPE or MPM
was benchmarked here, or that any algorithm is universally best. Compare further
changes against real iRig recordings if live diagnostics show accuracy or latency
problems. Candidate next experiments are pitch-dependent window sizes and attack
detection, keeping fast display estimates separate from accepted game answers.

Phrase Trail identifies complete chords and seventh-chord shells from up to the last four accepted note events
(including repeats), showing chord symbol, quality, and the chord root’s degree
relative to the selected root. It shows alternatives for ambiguous pitch sets,
and labels inferred missing fifths explicitly. It starts after three notes, does not invent missing roots/thirds/sevenths, and does not claim a key from a selected root alone.
Changing the root updates the degree without discarding the notes.

## Deferred Xcode recommendations (November 11, 2026)

Decision: document these suggestions and leave them alone for now. No build-setting
or Run-scheme changes were authorized as part of this review. These recommendations
were not evidence of an identified security problem; “safe updates” meant low risk
to apply, not fixes for known security vulnerabilities.

Reviewed recommendations:
- Enable recommended compiler warnings: useful maintenance checks, primarily for
  C/Objective-C code in the displayed list; limited immediate effect on this app.
- Enable Objective-C weak references in manual retain/release, Debug and Release:
  low-risk compatibility setting; little practical effect on our Swift sources.
- Whole-module optimization for Release: potentially useful runtime optimization,
  but its benefit has not been measured on the user's iPhone.
- Build active architecture only in Debug: development build-time convenience.
- Enable testability in Debug: support for automated tests, not a user-facing fix.
- Generated asset-symbol extensions and string-catalog symbol generation: optional
  conveniences with little immediate benefit for the current web-rendered UI.
- Inherit development team from project settings: optional signing cleanup. If
  revisited, preserve the current team and bundle identifier; the team is currently
  configured on the target, so do not simply remove that setting.

The shared Xcode Run scheme currently uses Debug with Swift optimization disabled;
Release uses optimized compilation. The detector's synthetic performance tests use
optimized code. Comparing a Release build on the physical iPhone may be useful in
future latency investigations, but switching the Run scheme is deferred too.
Release installation does not require App Store publication. No recommendation
above should be described as a proven latency improvement without measurement.

Reference: https://developer.apple.com/documentation/Xcode/build-settings-reference

## Playback loudness and native voices

Version 1.1.67 raises the default musical-note gain by 6 dB and the web limiter
ceiling to -1 dB. Native generated notes use peak scaling rather than hard
clipping, with a -1 dB ceiling. Existing Notes/Voice percentages are preserved.
Listen at a lower device volume initially and adjust the balance to taste.

iPhone speech now uses AVSpeechSynthesizer even when locked-screen practice is
off. The shared voice picker lists installed English native voices, including
Enhanced/Premium quality labels. Download higher-quality voices in iOS speech
accessibility settings, then reopen the app to refresh the list. Voice quality
and speaker loudness still require a listening check on the physical phone.

## Bundled Faye prompts

Version 1.1.68 ships Faye recordings for musical note names, intervals, scale
and chord qualities, degree numbers, and matrix directions. Faye is the default;
no device voice downloads, account, or network connection are required for
these prompts. Existing voice volume and speed settings also apply to recordings.
The voice picker can still select an installed system voice instead.

Prompts are assembled from local clips. If any phrase is unknown, the entire
prompt falls back to the installed system voice so no instruction is omitted.
On iPhone, AVAudioPlayer handles the sequence, including locked-screen practice.
Question changes and Stop cancel the current sequence. Web/Mac use local HTML
audio playback. Clips and their mapping live in static/audio/faye and
static/data/voice-faye.json; generation is a development task, never an app API.

## Extended Scale Chord Builder

In Scale Chord Builder settings, select any combination of Triads, Sevenths,
Ninths, Elevenths, and Thirteenths under Chord sizes. Existing settings default
to triads. Extensions are diatonic stacked thirds from the parent scale and
selected degree, including its altered tones. The prompt announces the size;
enter all 3–7 notes in order by playing one note at a time (any octave) or tapping
the circle. Each Gauntlet entry preserves its own chord-size selection.
Interval Training's settings and question types are unchanged.

## Scale Chord Drills and concise prompts

Version 1.1.70 integrates Scale Chord Drills. It supports quality-button answers,
sequential instrument chord tones, D4 repeat in Bass mode, fresh-note advance,
and independent Gauntlet settings. Play root, third, fifth and extensions in
order, one at a time, in any octave.

Scale Chord Builder now has a single Chord size dropdown. Older multi-size
settings use their first selected size; Gauntlet snapshots migrate the same way.
Question dictation omits the chord size, says “minor” for natural minor, and
omits “find” across games. Faye clips have shorter edge silence, no added gap
between adjacent phrases, and shorter punctuation pauses. Browser playback
prefetches the whole prompt to avoid loading a clip between spoken phrases.

## Scale Chord Drills: root and spelling practice

Enable **Include scale root and answer chord root first** to add a root-answer
stage before chord quality. Turn it off for scale-type and degree-only questions.
Choose **Chromatic circle** to accept a pitch by touch or instrument, or
**Natural notes with accidental dragging** to require exact spelling. Drag
clockwise for sharps and counterclockwise for flats: 30 degrees is one accidental,
60 degrees is a double. The center previews the selected spelling; release to
submit. Keyboard users can select a letter, adjust with left/right arrows, and
press Enter. Audio cannot establish spelling, so the strict root stage requires
the note control. Each Gauntlet step saves both options independently.

## Spoken-answer permissions after a privacy reset

The embedded WebKit spoken-answer feature needs speech-recognition authorization
as well as microphone access. Version 1.1.76 adds the missing speech usage
description, allowing WebKit to request permission when its state is unset.
Update the existing installation, then tap Start voice answers and allow the
permission prompts. This addresses a known permission-check failure path; a
successful build alone does not verify recognition on the physical phone.

## Spoken answers in Scale Degree Counting

Start practice, then choose **Start voice answers**. The existing speech-answer
controller announces the root and degree, plays its listening cue, accepts a
spoken natural-note answer, and advances after a correct answer. Repeat, next,
and pause commands use the same behavior as the other voice-enabled games.
Leaving the game stops recognition; switching questions keeps voice enabled.
This uses WebKit recognition and requires the speech and microphone permissions
above. Simulator checks do not prove recognition on the physical iPhone.

## Strict accidentals

Interval Training settings include **Strict accidentals** (off by default).
When enabled, keyboard and spoken answers preserve their note spelling. A correct
pitch with the wrong spelling plays a soft descending two-tone cue and waits for
a retry without changing score or advancing. It does not speak a correction.
Circle taps and instrument audio remain pitch-only. Generic tritone prompts
accept either spelling; named compound intervals such as augmented eleventh
require their specific spelling. The toggle is saved per Gauntlet step too.

## Fretboard Drills modes

**Note finding** keeps the original marked-note exercise. **Chord inversion
finding** asks for a triad or seventh-chord inversion around a marked root.
Enter one note per string from thickest to thinnest, in ascending pitch, including
the marked root position. Select chord types and inversions in game settings.
Undo and Clear let you revise unfinished answers. Touch answers specify positions;
iRig answers need the played string selected in Audio Controls. Audio pitch alone
does not establish a fretboard position.

Existing Gauntlet sequences and saved routines without a mode are migrated to
Note finding, preserving their durations and saved options. New steps can choose
Chord inversion finding independently. The original game identifier stays intact.

### Spoken note sequences

Scale Chord Builder and Interval Training's scale/chord builder modes accept
several notes in one utterance, for example “Alpha, Charlie sharp, Echo.” Notes
are graded in order, preserving spoken accidentals (including doubles). Each
submitted note gets a bell, wrong-note buzz, or neutral spelling cue when Strict
accidentals is enabled. There is no spoken correction for a batch. A phrase with
any errors stays unentered so the player can repeat it; previous accepted notes
remain. A completely correct phrase enters its notes and advances normally when
it completes the question. Single-note speech still works. Speech recognition
still requires on-device testing and may use the browser's online service.

### Native spoken answers while locked

Voice games now use Apple's Speech framework on iPhone. Start voice answers
while unlocked and allow microphone/speech permissions. Voice practice keeps its
microphone session active while locked automatically; the separate background
switch applies to instrument input. Recognition receives buffers only while
listening, not while prompts or answer feedback are playing. A 1.2-second gap
in transcript updates ends a spoken phrase; a fresh recognition request starts
for the next answer. Requests renew after idle time to avoid long-lived service
limits. On-device recognition is preferred when supported, otherwise Apple's
service may require a network connection.

Voice input uses the built-in microphone and takes over from instrument capture;
starting instrument capture pauses voice. Pausing voice, leaving the game, audio
interruptions, or a stalled background game stop the microphone. Existing WebKit
background heartbeat checks still stop practice rather than replaying stale
answers after unlocking. Recognition events also expire before they can grade
late answers. Browser/macOS speech input remains unchanged.

Validation includes bridge lifecycle/cancellation tests, full spoken-sequence
parsing and grading tests, and simulator gameplay checks. Continuous recognition
with the physical iPhone locked must still be checked on device; simulator and
build checks cannot establish background reliability or microphone accuracy.

### Degree Counting patterns

The existing Scale Degree Counting game is now displayed as Degree Counting,
keeping its internal ID and saved data. Settings offers Single Degree (the
original exercise) and Degree Patterns. Select preset formulas or enter custom
patterns, one per line, with 2–7 degrees from 1 to 7. These count natural letter
names only: D with 1–3–5 expects D, F, A. Tap or type each letter in order, or
speak a whole phrase with the shared per-note feedback and automatic advancement.
Existing Gauntlet entries and saved routines without an explicit mode remain
Single Degree; new pattern steps keep their own pattern selections.

### Spoken note input

Use recognizable words beginning with the desired letter, such as Alpha or Apple.

The native recognizer receives a balanced vocabulary of all seven letters and
accidentals, never the current answer. The parser handles common letter
homophones (sea/see → C, bee → B, eff → F), punctuation, hyphenated accidentals,
and compact spellings such as C# and Bb. B and D remain distinct; there is no
answer-aware correction. Codewords remain supported. These changes are tested
for parsing and UI behavior, not a claim of improved real-world recognition.

Apple documents short contextual vocabulary hints (up to 100 phrases) here:
https://developer.apple.com/documentation/speech/sfspeechrecognitionrequest/contextualstrings

### Bluetooth playback

Recording-enabled sessions allow Bluetooth A2DP output and default to the speaker
when no external output is selected. iOS manages connection/disconnection routing;
existing capture guards pause listening after hardware route changes, so resume
listening if prompted. Speech still uses the phone microphone, not the headset mic.

The requested USB-input + phone-speaker route is not forced: Apple's speaker
override also overrides input to the built-in microphone. Preserving iRig input
takes priority over silently switching microphones. A duplex USB interface may
retain its own output. Actual Bluetooth and iRig behavior requires device tests.
See https://developer.apple.com/library/archive/qa/qa1754/_index.html .

### Chord sound parity

Chord playback now shares `core/synth-chain.js` between live Tone.js audio and
the native route. For native playback, `core/rendered-chord.js` renders that
chain to stereo PCM, including oscillator, ADSR, filter, reverb, limiter, volume,
strum spacing, and duration. The iPhone plays those samples at unity gain rather
than resynthesizing the chord with a fixed waveform. Render caching includes
notes, all parameters and note level, and checks cancellation before sending.

Verification includes parameter and transport tests, actual WebKit waveform
checks (`tools/verify-chord-render.js`), and an iPhone simulator test through the
whole-correct-spoken-answer callback into native AVAudioPlayer. The simulator
check uses silent gain. Physical-device audio and locked-screen rendering must
still be tested; the simulator does not establish those. Other native cues and
single-note playback retain their existing renderers.
