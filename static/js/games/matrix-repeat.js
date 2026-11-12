import * as Voice from './voice.js';
import {getNoteName} from '../core/music-theory.js';
const intervals=await fetch(new URL('../../data/spoken-intervals.json',import.meta.url)).then(response=>response.json());
export function repeatMatrixQuestion(state,settings,notes,circle){
    const name=value=>notes?Voice.spokenNote(getNoteName(value,settings.accidental==='flats')):intervals[value];
    let prompt=`Center ${name(state.centerSemitone)}. `;
    if(circle){
        const center=(settings.matrixSize-1)/2,vertical=center-state.targetRow,horizontal=state.targetCol-center;
        prompt+=`Find the ${notes?'note':'interval'} ${Math.abs(vertical)} rows ${vertical>=0?'up':'down'}, ${Math.abs(horizontal)} columns ${horizontal>=0?'right':'left'}.`;
    }else prompt+=`Find every ${name(state.targetSemitone)}.`;
    Voice.speak(prompt,undefined,{force:true});
}
