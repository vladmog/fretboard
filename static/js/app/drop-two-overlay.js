import {dropTwoMovement} from '../core/drop-two.js';
import {getInstrumentMidiBases} from './state.js';
export function showDropTwoMovement(board,shape,voicing){
    if(voicing!=='drop2')return;
    const movement=dropTwoMovement(shape,getInstrumentMidiBases());
    if(movement)board.showNoteMovement(movement.source,movement.destination);
}
