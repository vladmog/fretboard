import { notePositions } from '../core/nearest-note.js';
import { CHROMATIC_NOTES } from '../core/music-theory.js';

// Exact sounding MIDI pitch, not pitch class. No scale/chord filtering and no
// assumed string: show every physical location in the displayed fret range.
export function playedNotePositions(midi, instrument) {
    return notePositions(instrument).filter(position => position.midi === midi);
}

export function createPlayedNoteInput(state) {
    let board=null, midi=null, instrument=null, timeout=null;
    function clear() {
        clearTimeout(timeout); timeout=null;
        board?.showPlayedPositions?.([], '');
        board=null; midi=null; instrument=null;
    }
    function show(event) {
        if (state.mode === 'games' || !state.fretboard) { clear(); return ''; }
        const positions=playedNotePositions(event.midi,state.instrument);
        const label=`${CHROMATIC_NOTES[event.midi%12]}${Math.floor(event.midi/12)-1}`;
        if (board!==state.fretboard || midi!==event.midi || instrument!==state.instrument) {
            board?.showPlayedPositions?.([], '');
            board=state.fretboard; midi=event.midi; instrument=state.instrument;
            board.showPlayedPositions(positions,label);
        }
        clearTimeout(timeout);
        // Brief detection dips should not make the overlay flicker. Native
        // previews refresh this while a confirmed note continues to ring.
        timeout=setTimeout(clear,650);
        return positions.length ? `Showing ${label} at ${positions.length} matching position${positions.length===1?'':'s'}.` : `${label} is outside the displayed fretboard range.`;
    }
    return {show,clear};
}
