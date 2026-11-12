import {findChords,getNoteIndex} from './music-theory.js';

/** Four played note events; octave duplicates count as events but not new chord tones. */
export function phraseChord(notes,root){
    const recent=notes.filter(Number.isInteger).slice(-4);
    if(recent.length<4)return {recent,matches:[]};
    const pitches=new Set(recent.map(midi=>((midi%12)+12)%12));
    const matches=findChords(pitches).filter(chord=>{
        const chordPitches=new Set(chord.notes.map(getNoteIndex));
        return chordPitches.size===pitches.size && [...pitches].every(p=>chordPitches.has(p));
    }).map(chord=>({...chord,degree:(getNoteIndex(chord.root)-root+12)%12}));
    // The selected root provides context, but cannot uniquely disambiguate a chord.
    matches.sort((a,b)=>(a.degree===0?-1:0)-(b.degree===0?-1:0)||a.degree-b.degree||a.symbol.localeCompare(b.symbol));
    return {recent,matches};
}
