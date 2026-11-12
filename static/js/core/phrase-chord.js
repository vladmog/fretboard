import {findChords,getNoteIndex,INTERVALS} from './music-theory.js';

/** Four played note events; octave duplicates count as events but not new chord tones. */
export function phraseChord(notes,root){
    const recent=notes.filter(Number.isInteger).slice(-4);
    if(recent.length<3)return {recent,matches:[]};
    const pitches=new Set(recent.map(midi=>((midi%12)+12)%12));
    const matches=findChords(pitches).flatMap(chord=>{
        const chordPitches=new Set(chord.notes.map(getNoteIndex));
        const degree=(getNoteIndex(chord.root)-root+12)%12;
        if(chordPitches.size===pitches.size && [...pitches].every(p=>chordPitches.has(p)))return [{...chord,degree,shell:false}];
        // Only infer an omitted fifth in a four-tone seventh chord. Never
        // invent a root, third, seventh or extension from arbitrary subsets.
        const fifth=chord.intervals.find(interval=>['5','b5','#5'].includes(interval));
        if(chordPitches.size!==4 || pitches.size!==3 || !fifth ||
           !chord.intervals.some(interval=>['7','b7','bb7'].includes(interval)))return [];
        const fifthPitch=(getNoteIndex(chord.root)+INTERVALS[fifth])%12;
        chordPitches.delete(fifthPitch);
        return [...pitches].every(p=>chordPitches.has(p))?[{...chord,degree,shell:true}]:[];
    });
    // The selected root provides context, but cannot uniquely disambiguate a chord.
    matches.sort((a,b)=>(a.degree===0?-1:0)-(b.degree===0?-1:0)||a.degree-b.degree||a.symbol.localeCompare(b.symbol));
    return {recent,matches};
}
