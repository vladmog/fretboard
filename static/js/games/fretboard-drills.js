import {circleAngle,renderCircleLayoutSetting} from './circle-layout.js';
import {createFretboardInversions,renderInversionSettings} from './fretboard-inversions.js';
import {sanitizeInversionSettings} from '../core/fretboard-inversions.js';
import {hearPlayCandidates} from '../core/hear-play-target.js';
import { routeNextRound } from './round-routing.js';
import {drillCandidates,sanitizeDrillDistance} from '../core/fretboard-drill-distance.js';
import {attachCircleDrag} from './circle-drag.js';
/** Identify a marked fretboard position using the chromatic circle. */
import {createFretboard} from '../core/fretboard.js';
import {notePositions} from '../core/nearest-note.js';
import {instrumentConfig} from '../core/voice-leading.js';
import {getNoteName} from '../core/music-theory.js';
import {attachRegionLayout} from './region-layout.js';
import {createSettingsStore} from './storage.js';
import {beginPracticeQuestion} from './practice-log.js';
import {gameState,setAwaitingAdvance} from './session.js';
import * as Sound from '../core/sound.js';
export function createFretboardDrills(hear=false) {
const store=createSettingsStore(hear?'fretboard-hear-play-settings':'fretboard-drills-settings',{maxFrets:2,maxStrings:1,showLabels:true,circlePortrait:0,circleLandscape:0,limitDistance:false,distance:1},s=>{sanitizeInversionSettings(s);s.showLabels=s.showLabels!==false;s.limitDistance=s.limitDistance===true;s.distance=sanitizeDrillDistance(s.distance);s.maxFrets=Math.max(1,Math.min(15,Math.round(Number(s.maxFrets)||2)));s.maxStrings=Math.max(0,Math.min(5,Math.round(Number(s.maxStrings)||0)));});
function loadSettings(){store.settings.mode='note-finding';store.load();sanitizeInversionSettings(store.settings);}
const configuration={key:store.configuration.key,get(){loadSettings();return JSON.parse(JSON.stringify(store.settings));},set:value=>store.configuration.set({mode:'note-finding',...value})};
const inversionGame=createFretboardInversions(()=>store.settings,()=>instrument);
const isInversions=()=>!hear&&store.settings.mode==='chord-inversions';
const el=(tag,text='',cls='')=>{const node=document.createElement(tag);node.textContent=text;node.className=cls;return node;};
const names=['C','C♯ / D♭','D','D♯ / E♭','E','F','F♯ / G♭','G','G♯ / A♭','A','A♯ / B♭','B'];
let history=[],reference=null,previousQuestion=null;
let instrument='guitar',active=false,solved=false,position,lastPosition='',count=0,board,detach,observer,circle,status,counter,log;
function cleanup(){inversionGame.cleanup();active=false;setAwaitingAdvance(false);detach?.();detach=null;observer?.disconnect();observer=null;board=null;}
function replay(){if(isInversions())return inversionGame.repeatQuestion();if(active&&hear&&position)Sound.playNote(getNoteName(position.midi%12),Math.floor(position.midi/12)-1);}
function handleInstrument(event){
    if(isInversions())return inversionGame.handleInstrument(event);
    if(event.type==='note'){
        if(hear&&active&&!solved&&event.midi===reference?.midi){
            replay();
            status.textContent='Target replayed';
            delete status.dataset.result;
            return 'Target replayed';
        }
        answer(event.midi%12,event.midi);
    }
    return solved?'Correct':'Listen and try the target note.';
}
function paintBoard(){
    board?.clearMarkers();
    if(!hear&&store.settings.limitDistance&&previousQuestion)board?.showNoteMovement(previousQuestion,position,{
        className:'drill-note-movement',originClass:'drill-previous-note',
        originText:getNoteName(previousQuestion.midi%12),
        label:`Previous question note ${getNoteName(previousQuestion.midi%12)}, arrow to current question note`
    });
    if(hear&&reference)board?.setMarker(reference.string,reference.fret,{text:getNoteName(reference.midi%12),color:'#333',borderColor:'#111',textColor:'#fff'});
    if(!hear||solved)board?.setMarker(position.string,position.fret,{text:solved?getNoteName(position.midi%12):'',color:solved?'#32CD32':'#333',borderColor:'#111',textColor:solved?'#111':'#fff'});
}
function answer(pitch,midi=null){
    if(!active||solved)return;
    const correct=hear&&midi!==null ? midi===position.midi : pitch===position.midi%12;log(correct);
    status.textContent=correct?'Correct':'Try again';status.dataset.result=correct?'correct':'incorrect';
    if(correct){solved=true;count++;counter.textContent=`${count} answered`;paintBoard();paintCircle();setAwaitingAdvance(true);}
    if(gameState.soundEnabled){if(correct){if(!hear)Sound.playNote(getNoteName(pitch)+'4');}else Sound.playError();}
}
function paintCircle(){
    if(!circle)return;const prompt=circle.querySelector('.fret-identify-prompt');circle.replaceChildren();if(prompt)circle.append(prompt);
    for(let pitch=0;pitch<12;pitch++){
        const isAnswer=solved&&pitch===position.midi%12;
        const b=el('button',(store.settings.showLabels||isAnswer)?names[pitch].replace(' / ','\n'):'','fret-identify-note');b.type='button';
        const angle=circleAngle(pitch,store.settings);
        b.style.left=`${50+39*Math.cos(angle)}%`;b.style.top=`${50+39*Math.sin(angle)}%`;
        b.style.background=isAnswer?'#32CD32':pitch%2?'#777':'#000';
        if(isAnswer){b.style.borderColor='#167326';b.style.color='#111';}
        b.setAttribute('aria-label',names[pitch]);
        b.addEventListener('click',()=>{if(solved)advance();else answer(pitch);});circle.append(b);
    }
}
function round(){
    if(isInversions())return inversionGame.continueRound();
    if(routeNextRound())return;
    cleanup();active=true;solved=false;
    if(hear)reference=position || notePositions(instrument)[Math.floor(Math.random()*notePositions(instrument).length)];
    const candidates=hear?hearPlayCandidates(instrument,reference,store.settings.maxFrets,store.settings.maxStrings):drillCandidates(instrument,position,store.settings.limitDistance,store.settings.distance,history);
    previousQuestion=position;
    position=candidates[Math.floor(Math.random()*candidates.length)];lastPosition=`${position.string}:${position.fret}`;history=[...history,position].slice(-3);
    log=beginPracticeQuestion(hear?'hear-play':'fretboard-position-id',[instrument,String(position.string),String(position.fret)]);
    const root=el('div','','note-region-round fret-identify-round');
    const panel=el('div','','note-region-controls');
    const prompt=el('button',hear?'Replay':'What note?','fret-identify-prompt');prompt.type='button';if(hear)prompt.addEventListener('click',replay);
    circle=el('div','','fret-identify-circle');circle.setAttribute('aria-label','Choose the note on the chromatic circle');paintCircle();
    status=el('p','','fret-identify-feedback');status.setAttribute('role','status');counter=el('p',`${count} answered`,'game-round-counter');
    circle.append(prompt);panel.append(circle,status,counter);
    const applyCirclePosition=attachCircleDrag(prompt,circle,store.settings,()=>store.save(),advance);
    const host=el('div','','voice-leading-board');host.setAttribute('aria-label','Identify the marked fretboard position');root.append(panel,host);
    document.getElementById('game-content').replaceChildren(root);
    function draw(mobile){host.replaceChildren();board=createFretboard(host,{tuning:instrumentConfig(instrument).tuning,frets:15,vertical:mobile,screenRotation:mobile?-(Number(root.dataset.markerTextRotation)||0):undefined,markerTextRotation:mobile?Number(root.dataset.markerTextRotation)||0:0});paintBoard();
        if(hear)board.onFretClick((string,fret)=>{const tapped=notePositions(instrument).find(p=>p.string===string&&p.fret===fret);if(tapped)answer(tapped.midi%12,tapped.midi);});
        for(const property of ['left','top','bottom','height','--drill-circle-size'])panel.style.removeProperty(property);
        if(mobile){
            const svg=host.querySelector('svg');
            const bounds=host.getBoundingClientRect(),view=svg.viewBox.baseVal;
            const phone=Math.min(innerWidth,innerHeight)<=600;
            if(root.dataset.controls==='right'){
                const renderedWidth=view.width*Math.min(bounds.width/view.width,bounds.height/view.height);
                const edge=bounds.left+(bounds.width+renderedWidth)/2;
                panel.style.left=`${edge}px`;
                panel.style.setProperty('--drill-circle-size',`${phone?Math.min(innerWidth-edge-4,innerHeight-160):Math.min(innerWidth/2-24,innerHeight-190)}px`);
            }else{
                const renderedHeight=view.width*Math.min(bounds.height/view.width,bounds.width/view.height);
                const boardTop=bounds.top+(bounds.height-renderedHeight)/2;
                const boardBottom=boardTop+renderedHeight;
                const top=root.dataset.controls==='top'?0:boardBottom;
                const bottom=root.dataset.controls==='top'?boardTop:innerHeight;
                panel.style.top=`${top}px`;panel.style.bottom='auto';panel.style.height=`${bottom-top}px`;
                // Navigation and feedback sit beside the circle in landscape.
                panel.style.setProperty('--drill-circle-size',`${Math.max(1,Math.min(innerWidth-80,bottom-top-(phone?4:100)))}px`);
            }
        }
        applyCirclePosition();
    }
    root.dataset.hearPlay=String(hear);
    detach=attachRegionLayout(root,host,draw);
    if(hear)replay();
    let width=host.clientWidth;observer=new ResizeObserver(()=>{if(width!==host.clientWidth){width=host.clientWidth;draw(root.classList.contains('note-region-mobile'));}});observer.observe(host);
}
function advance(){if(isInversions())return inversionGame.advance();if(active&&solved)round();}
function renderTitlePage(){cleanup();loadSettings();const root=el('div','','voice-leading');const start=el('button','Start practice');start.addEventListener('click',()=>{count=0;position=null;history=[];if(isInversions())inversionGame.startRound();else round();});root.append(el('h2',hear?'Hear It, Play It':'Fretboard Drills'),el('p',hear?'Hear a nearby note and answer by playing it, tapping its fretboard position, or choosing its note on the circle. Play the displayed reference note to replay the target without an incorrect answer. The target becomes your next reference. Audio and fretboard answers match the octave; the circle matches the note name.':isInversions()?'Build the requested chord inversion around the marked root. Tap the notes from thickest string to thinnest, moving up the frets when a string has multiple notes.':'Identify the marked note using the chromatic circle.'),start);document.getElementById('game-content').replaceChildren(root);}
function renderSettings(body){
    body.replaceChildren();
    if(!hear){
        sanitizeInversionSettings(store.settings);
        const label=el('label','Mode ','game-setting-label'),select=el('select','','game-setting-select');
        for(const [value,text]of [['note-finding','Note finding'],['chord-inversions','Chord inversion finding']]){const option=el('option',text);option.value=value;select.append(option);}
        select.value=store.settings.mode;select.setAttribute('aria-label','Fretboard drill mode');
        select.addEventListener('change',()=>{store.settings.mode=select.value;store.save();renderTitlePage();renderSettings(body);});label.append(select);body.append(label);
        if(isInversions()){renderInversionSettings(body,store.settings,()=>{store.save();inversionGame.refreshSettings();},instrument,()=>renderSettings(body));return;}
    }
    renderCircleLayoutSetting(body,store.settings,()=>store.save(),paintCircle);
    if(hear){
        for(const [key,title,max,min] of [['maxFrets','Maximum fret distance',15,1],['maxStrings','Maximum string distance',5,0]]){
            const label=el('label',title+' ','note-region-distance'),input=el('input');input.type='number';input.min=String(min);input.max=String(max);input.value=String(store.settings[key]);input.setAttribute('aria-label',title);
            input.addEventListener('change',()=>{store.settings[key]=Math.max(min,Math.min(max,Math.round(Number(input.value)||min)));input.value=String(store.settings[key]);store.save();});label.append(input);body.append(label);
        }
    }
    const label=el('label','','note-region-limit-toggle'),input=el('input');input.type='checkbox';input.checked=store.settings.showLabels;
    label.append(input,el('span','Show circle note labels'));body.append(label);
    input.addEventListener('change',()=>{store.settings.showLabels=input.checked;store.save();paintCircle();});
    if(hear)return;
    const limitLabel=el('label','','note-region-limit-toggle'),limit=el('input');limit.type='checkbox';limit.checked=store.settings.limitDistance;
    limitLabel.append(limit,el('span','Limit distance to next note'));body.append(limitLabel);
    const field=el('label','Distance (strings and frets) ','note-region-distance'),number=el('input');
    number.type='number';number.min='1';number.max='15';number.step='1';number.inputMode='numeric';number.value=String(store.settings.distance);
    number.setAttribute('aria-label','Maximum distance in strings and frets');field.append(number);field.hidden=!limit.checked;body.append(field);
    limit.addEventListener('change',()=>{store.settings.limitDistance=limit.checked;field.hidden=!limit.checked;store.save();if(board)paintBoard();});
    number.addEventListener('change',()=>{store.settings.distance=sanitizeDrillDistance(number.value);number.value=String(store.settings.distance);store.save();});
}

return {repeatQuestion:replay,handleInstrument,configuration,continueRound:round,startRound(){loadSettings();if(isInversions())return inversionGame.startRound();count=0;position=null;history=[];round();},configure(value){const nextInstrument=value.instrument||'guitar';if(nextInstrument!==instrument){position=null;history=[];}instrument=nextInstrument;},renderTitlePage,renderSettings,cleanup,advance,handleNoteKey:pitch=>{if(!isInversions())answer(pitch);}};

}
export default createFretboardDrills();
