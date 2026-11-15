# Spoken-note recognition experiment

## Separate the three problems

1. Audio-to-transcript: Apple's recognizer may transcribe spoken A as “hey,” or confuse B and D.
2. Transcript-to-notes: our deterministic parser maps a fixed musical vocabulary. It must not use a game's expected answer to repair a transcript.
3. Speech output: note prompts are unrelated to recognition. Normalize isolated uppercase note letters before system synthesis; bundled Faye lookup is already case-insensitive. Verify audible output on the device, including fallback prompts, before declaring the reported “capital C” issue resolved.

## Current evidence

The user reported A → “hey.” This is a real observed transcript, now a regression fixture. “Hey” maps to A only in accepted note grammar; “hey there” is rejected. This correction does not prove acoustic accuracy. Existing automated tests use text and cannot evaluate recognition from actual speech.

## Repeatable device evaluation

Voice Input Test includes a guided 11-item vocabulary check: all seven letters plus sharp, flat, double flat, and double sharp once each. Standalone modifiers are evaluated only in the test; they do not become game answers. This quick check does not evaluate connected speech, full-sequence accuracy, or false acceptance of unrelated speech. Those require separate targeted tests after inspecting this baseline. Read the displayed phrase, wait for the result, then select Next. Skip records no result. Expected answers are never passed to the recognition engine or parser. Keep microphone position and environment consistent across comparison runs.

Export includes the expected phrase, raw transcript, alternative transcripts when available, interpreted spellings, exact sequence outcome, false accepts, missing results, app version, engine, and listening-to-final time. This duration includes user reaction and speaking time; it is NOT a measurement of decoder latency. No audio is saved. Native currently supplies one transcript; diagnostics must not imply alternatives exist when they do not.

Run multiple sessions, with a separate later session reserved for validation rather than tuning. Compare exact note/accidental sequence accuracy, B↔D substitutions, missing results, and false acceptance of non-answers. Note-letter accuracy and accidental accuracy should be considered separately when analyzing reports. Silence-only trials require a manual Skip and are not a decoder benchmark. Include additional unfamiliar phrases in held-out testing; passing this fixed set is not proof of general accuracy.

## Candidate changes, in order

- Preserve current balanced contextual phrases as baseline.
- Evaluate Apple's custom on-device language model with balanced notes, accidental vocabulary, sequences, and pronunciations. Do not bias it toward the current game's root or answer. Keep a baseline switch so comparable device runs can be collected.
- If acoustic B/D confusion remains, compare recognition engines on the same consented recordings. Transcript exports alone cannot replay or measure acoustic recognition; recording/replay would be a separate addition.
- Do not switch to a large generative model to guess the intended answer. Correct guesses can mask real musical mistakes.

Apple's supported customization approach and its constraints:
https://developer.apple.com/videos/play/wwdc2023/10101/
https://developer.apple.com/documentation/speech/sfspeechrecognitionrequest/contextualstrings

Custom language-model implementation and empirical comparisons are not yet complete. The present change provides the measurement harness and the observed A/hey correction, not a claim of robust natural-letter recognition.
