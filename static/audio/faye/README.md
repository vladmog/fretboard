# Bundled Faye voice

105 short speech recordings generated with Higgsfield Seed Audio using the
user-selected Faye preset. These are app assets, not an on-device speech model.
The phrase-to-file mapping is in `../../data/voice-faye.json`.

Audio is mono AAC at 24 kHz, with leading/trailing silence trimmed and loudness
normalized to -18 LUFS / -1 dB true peak before AAC encoding. App voice volume
and speed are applied during playback. Unknown prompts fall back as a whole to
the installed system voice.

To import completed generations, use `tools/import-voice-clips.py` from the
repository with an indexed job JSON file. Generation happens during development;
there are no generation credentials or external speech requests in the app.
