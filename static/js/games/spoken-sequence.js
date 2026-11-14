import {needsSpellingRetry} from './note-spelling.js';

/** Grade against fixed slots, so a wrong middle note cannot shift later answers. */
export function gradeSpokenSequence(state,notes,strict=false){
    const expected=state.activeMode==='scale-builder'?state.scaleNotes:state.chordNotes;
    return notes.map((item,index)=>{
        const currentDegreeIndex=state.currentDegreeIndex+index;
        if(item.note!==expected?.[currentDegreeIndex])return 'wrong';
        return strict&&needsSpellingRetry({...state,currentDegreeIndex},item.note,item.spelling)?'spelling':'correct';
    });
}
