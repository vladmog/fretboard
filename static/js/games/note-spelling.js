import * as Theory from '../core/music-theory.js';

export function expectedAnswerSpelling(state) {
 if(state.activeMode==='chord-builder')return (state.scaleChordQuestion?.notes||Theory.buildChord(state.currentRoot,state.currentChordType).notes)[state.currentDegreeIndex];
 if(state.activeMode==='scale-builder')return Theory.buildScale(state.currentRoot,state.currentScaleType).notes[state.currentDegreeIndex];
 if(state.activeMode==='interval-to-root')return state.currentRoot;
 const semitone=state.activeMode==='interval-to-interval'?state.targetSemitone:state.currentSemitone;
 // A prompt named only "Tritone" does not specify augmented fourth vs diminished fifth.
 const degree=[1,2,2,3,3,4,null,5,6,6,7,7,8,9,9,10,10,11,11,12,13,13,14,14,15][semitone];
 if(!degree||!state.currentRoot)return null;
 const letters='CDEFGAB',letter=letters[(letters.indexOf(state.currentRoot[0])+degree-1)%7];
 return Theory.spellNoteForDegree((Theory.getNoteIndex(state.currentRoot)+semitone)%12,letter);
}
// A spelling-only retry never changes the normal wrong-pitch grading path.
export function needsSpellingRetry(state,pitch,spelling){
 if(!spelling)return false;
 const expected=expectedAnswerSpelling(state);
 const normalize=n=>n.replaceAll('♯','#').replaceAll('♭','b');
 return !!expected&&Theory.getNoteIndex(expected)===pitch&&normalize(spelling)!==normalize(expected);
}
