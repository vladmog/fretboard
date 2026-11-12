import * as Theory from './music-theory.js';

// Root-first arpeggios: identify the performed chord independently of the target.
export function identifyArpeggio(notes, allowedTypes) {
    if (!notes.length) return [];
    const root = notes[0] % 12;
    const intervals = [...new Set(notes.map(n => (n - root + 120) % 12))].sort((a,b) => a-b);
    return allowedTypes.filter(type => {
        const formula = Theory.CHORD_TYPES[type];
        if (!formula) return false;
        const expected = [...new Set(formula.intervals.map(n => Theory.INTERVALS[n] % 12))].sort((a,b) => a-b);
        return expected.length === intervals.length && expected.every((n,i) => n === intervals[i]);
    });
}

export function validInstrumentEvent(event) {
    if (!event || !['note','position','preview','preview-clear','commit','clear','next'].includes(event.type)) return false;
    if (!['note','position','preview'].includes(event.type)) return true;
    if (!Number.isInteger(event.midi) || event.midi < 23 || event.midi > 88) return false;
    if (!['bass','guitar'].includes(event.instrument)) return false;
    if (event.type === 'position') {
        const bases = event.instrument === 'bass' ? [28,33,38,43] : [40,45,50,55,59,64];
        return Number.isInteger(event.string) && event.string >= 1 && event.string <= bases.length &&
            Number.isInteger(event.fret) && event.fret >= 0 && event.fret <= 15 &&
            bases[bases.length-event.string] + event.fret === event.midi;
    }
    return true;
}
