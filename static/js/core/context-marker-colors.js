import {STRING_MIDI_BASES} from './music-theory.js';
import {octaveRange, pitchColor} from './octave-shading.js';

// Match the local board cell, hiding the string behind the marker without a white disc.
export function contextMarkerColors(string, fret, {midiBases=STRING_MIDI_BASES, frets=15, root=0, octaveShading=false}={}) {
    const gray = octaveShading && fret > 0
        ? pitchColor(midiBases[midiBases.length-string]+fret, root, ...octaveRange(midiBases,frets,root))[0]
        : 232;
    const outline = Math.round(gray * .54);
    const label = Math.round(gray * .43);
    return {
        color: fret === 0 ? 'none' : `rgb(${gray},${gray},${gray})`,
        borderColor: `rgb(${outline},${outline},${outline})`,
        borderWidth: 1.5,
        textColor: `rgb(${label},${label},${label})`
    };
}
