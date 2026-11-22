import {STRING_MIDI_BASES} from './music-theory.js';
/** A drop-two voicing lowers the second-highest close-position tone one octave. */
export function isDropTwo(pitches) {
    if (pitches.length < 3 || pitches.length > 4 || new Set(pitches.map(n=>n%12)).size!==pitches.length) return false;
    const sorted=[...pitches].sort((a,b)=>a-b);
    const lifted=sorted[0]+12;
    const restored=[lifted,...sorted.slice(1)].sort((a,b)=>a-b);
    return restored.at(-1)-restored[0]<12 && restored.at(-2)===lifted;
}

/** One visible fingering of the original pitch; pitch, not string, defines the drop. */
export function dropTwoMovement(shape,midiBases=STRING_MIDI_BASES,maxFret=15) {
    if(!shape?.positions?.length || !isDropTwo(shape.positions.map(p=>p.midi)))return null;
    const destination=shape.positions.reduce((a,b)=>a.midi<b.midi?a:b);
    const originalMidi=destination.midi+12;
    const usedStrings=new Set(shape.positions.map(p=>p.string));
    const candidates=midiBases.map((base,i)=>({string:midiBases.length-i,fret:originalMidi-base,midi:originalMidi}))
        .filter(p=>p.fret>=0&&p.fret<=maxFret);
    const score=p=>(usedStrings.has(p.string)?0:100)+Math.max(0,shape.low-p.fret,p.fret-shape.high)*10+Math.abs(p.fret-destination.fret);
    candidates.sort((a,b)=>score(a)-score(b)||a.string-b.string);
    return candidates.length?{source:candidates[0],destination}:null;
}
