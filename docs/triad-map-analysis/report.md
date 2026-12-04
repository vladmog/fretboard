# Handwritten triad chart: measured anchor geometry

Manually digitized glyph centers from the supplied photograph; not automated OCR. Approximate uncertainty +/- 3 px. Ambiguous repeated glyphs in outer three-string tiles are flagged; anchors are selected by the inward-facing corner consistently across groups.

Robust fitted grid: 17.00 px per horizontal step; 16.75 px per vertical step. This is a fit to annotated landmarks, not an automatic measurement of paper dots.

| Slot | Median pixel offset | Candidate grid offset | Pitch change if one continuous fourths fretboard |
|---|---|---|---|
| three-upper-left | -18, -68 | -1, -4 | 7 semitones |
| three-upper-right | 17, -70 | 1, -4 | 9 semitones |
| two-upper-left | -69, -17 | -4, -1 | 1 semitones |
| two-upper-right | 67, -18 | 4, -1 | 9 semitones |
| two-lower-left | -69, 15 | -4, 1 | 3 semitones |
| two-lower-right | 67, 15 | 4, 1 | 11 semitones |
| three-lower-left | -17, 66 | -1, 4 | 3 semitones |
| three-lower-right | 17, 66 | 1, 4 | 5 semitones |

## Residuals against the common anchor template

Anchor 1:
- three-upper-left: residual 2.0 px
- three-upper-right: residual 3.0 px
- two-upper-left: residual 17.0 px (outside approximate annotation tolerance)
- two-upper-right: residual 1.6 px
- two-lower-left: residual 16.1 px (outside approximate annotation tolerance)
- two-lower-right: residual 2.0 px
- three-lower-left: residual 1.0 px
- three-lower-right: residual 1.0 px
Anchor 3:
- three-upper-left: residual 1.0 px
- three-upper-right: residual 0.0 px
- two-upper-left: residual 1.3 px
- two-upper-right: residual 2.0 px
- two-lower-left: residual 1.0 px
- two-lower-right: residual 1.0 px
- three-lower-left: residual 2.2 px
- three-lower-right: residual 1.0 px
Anchor 5:
- three-upper-left: residual 3.2 px
- three-upper-right: residual 3.2 px
- two-upper-left: residual 1.3 px
- two-upper-right: residual 3.3 px
- two-lower-left: residual 1.8 px
- two-lower-right: residual 3.5 px
- three-lower-left: residual 1.0 px
- three-lower-right: residual 1.0 px

## Central unboxed voicings

- Anchor 1: 3 at (-1, -1); 1 at (0, 0); 5 at (0, 1). Verified against fourths tuning.
- Anchor 3: 5 at (-2, -1); 3 at (0, 0); 1 at (1, 1). Verified against fourths tuning.
- Anchor 5: 1 at (0, -1); 5 at (0, 0); 3 at (2, 1). Verified against fourths tuning.

## Conclusion

The surrounding anchor template is approximately x = +/-1, y = +/-4 for the three-string boxes, and x = +/-4, y = +/-1 for the two-string boxes. The boxes must be constructed outward from these anchors, not centered in equal-sized cells. The root-centered left pair is a measurable exception (about one extra horizontal step).

The repeated labels are not all literal unisons on one continuous fourths-tuned fretboard under these coordinates. Literal same-pitch-class positions obey (fret offset - 5 * downward string offset) modulo 12 = 0. Confirm whether these are schematic copies separated by whitespace before replacing the app geometry.

The center itself also contains the other two chord tones. Its bass note depends on the chosen anchor: root-centered has fifth in bass; third-centered has root in bass; fifth-centered has third in bass. A second inversion has multiple fretboard voicings.

- Some glyphs in outer three-string boxes are ambiguous or repeated. These measurements establish anchor layout, not a verified transcription of every note.
- Root-centered left two-string anchors are about one paper grid step farther left than the corresponding anchors in the other groups.
- Do not interpret the whitespace between separate boxes as playable frets/strings without confirmation.
