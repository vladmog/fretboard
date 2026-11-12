import {notePositions} from './nearest-note.js';
export function hearPlayCandidates(instrument,reference,frets=2,strings=1) {
    return notePositions(instrument).filter(p=>p.midi!==reference.midi && Math.abs(p.fret-reference.fret)<=frets && Math.abs(p.string-reference.string)<=strings);
}
