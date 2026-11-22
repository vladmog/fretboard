import {circleAngle,renderCircleLayoutSetting} from './circle-layout.js';
import {degreePatternQuestions,sanitizeDegreeSettings} from '../core/degree-patterns.js';
import {renderDegreePatternSettings} from './degree-pattern-settings.js';
import {createIntervalVoice} from './interval-voice.js';
import { routeNextRound } from './round-routing.js';
import * as Voice from './voice.js';
import {createSettingsStore} from './storage.js';
import {DEGREE_LETTERS} from '../core/degree-counting.js';
import {getIntervalColor,getNoteIndex} from '../core/music-theory.js';
import {beginPracticeQuestion} from './practice-log.js';
import {gameState,setAwaitingAdvance} from './session.js';
import * as Sound from '../core/sound.js';
const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;e.className=cls;return e;};
const natural={0:'C',2:'D',4:'E',5:'F',7:'G',9:'A',11:'B'};
const store=createSettingsStore('fretboard-degree-counting-settings',{mode:'single',showColors:false,showLabels:true,showDegrees:false},sanitizeDegreeSettings);
function loadSettings(){store.settings.mode='single';store.load();sanitizeDegreeSettings(store.settings);}
const configuration={key:store.configuration.key,get(){loadSettings();return JSON.parse(JSON.stringify(store.settings));},set:value=>store.configuration.set({mode:'single',...value})};
let circle,answerCell,feedback=null;
let active=false,solved=false,question,last='',count=0,status,counter,log,index=0;
let answerCells=[];
const voice=createIntervalVoice({
 getState:()=>({currentRoot:question?.root||'C',currentRootIndex:getNoteIndex(question?.root||'C'),activeMode:'scale-builder',scaleNotes:(question?.answers||['C']).map(getNoteIndex),currentDegreeIndex:index,answered:solved,inputLocked:!active}),
 question:()=>`${Voice.spokenNote(question.root).toLowerCase()}\n\n${question.degrees.map(n=>Voice.spokenName(String(n))).join(', ')}`,
 submit:pitch=>answer(pitch),onSequenceMistake:()=>log(false),next:()=>round(),restart:()=>round(),roundSounds:()=>{}
});
function cleanup(){active=false;voice.stop();setAwaitingAdvance(false);Voice.cancel();}
function repeatQuestion(){if(active&&!solved)voice.announce();}
function answer(pitch,spelling){
    if(!active||solved)return;
    voice.answer(pitch,()=>{
    const expected=question.answers[index];
    const correct=natural[pitch]===expected&&(!spelling||spelling.toUpperCase()===expected);
    feedback={pitch,correct};status.textContent=correct?'Correct':'Try again';
    if(!correct)log(false);
    if(correct){answerCells[index].textContent=expected;index++;solved=index===question.answers.length;
        status.textContent=solved?'Correct':`${index} of ${question.answers.length} letters`;
        if(solved){log(true);count++;counter.textContent=`${count} answered`;setAwaitingAdvance(true);}}
    paintCircle();
    if(gameState.soundEnabled){if(correct){if(!voice.enabled)Sound.playNote(expected+'4');}else Sound.playError();}
    });
}
function round(){
    if(routeNextRound())return;
    setAwaitingAdvance(false);Voice.cancel();active=true;solved=false;feedback=null;index=0;answerCells=[];
    const all=degreePatternQuestions(store.settings),pool=all.filter(q=>q.id!==last);
    if(!all.length){active=false;voice.pause();document.getElementById('game-content').replaceChildren(el('p','Choose at least one degree pattern in Settings.'));return false;}
    const candidates=pool.length?pool:all;question=candidates[Math.floor(Math.random()*candidates.length)];last=question.id;
    log=beginPracticeQuestion(store.settings.mode==='patterns'?'degree-pattern-counting':'scale-degree-counting',[question.root,question.degrees.join('-')]);
    const root=el('div','','game-play-area degree-counting-round');
    const prompt=el('div','','degree-counting-prompt');prompt.setAttribute('aria-label',`Root ${question.root}, degrees ${question.degrees.join(", ")}`);
    prompt.addEventListener('click',repeatQuestion);
    if(store.settings.mode==='single'){
        answerCell=el('span','?','degree-counting-answer');answerCells=[answerCell];
        prompt.append(el('span','1','degree-counting-degree'),el('span',String(question.degrees[0]),'degree-counting-degree'),el('span',question.root,'degree-counting-root'),answerCell);
    }else{
        prompt.classList.add('degree-counting-pattern');
        prompt.append(el('div',`Root ${question.root}`,'degree-pattern-root'));
        const slots=el('div','','degree-pattern-slots');
        for(const degree of question.degrees){const slot=el('div','','degree-pattern-slot'),cell=el('span','?','degree-counting-answer');answerCells.push(cell);slot.append(el('span',String(degree),'degree-counting-degree'),cell);slots.append(slot);}
        prompt.append(slots);
    }
    circle=el('div','','fret-identify-circle degree-counting-circle');circle.setAttribute('aria-label','Choose the natural note letter');paintCircle();
    status=el('p','','degree-counting-announcement');status.setAttribute('role','status');counter=el('p',`${count} answered`,'game-round-counter');
    circle.append(prompt);root.append(counter,circle,status);document.getElementById('game-content').replaceChildren(root);
    voice.mount(root);repeatQuestion();return true;
}
function paintCircle(){
    if(!circle||!active)return;const prompt=circle.querySelector('.degree-counting-prompt');circle.replaceChildren();if(prompt)circle.append(prompt);
    for(let pitch=0;pitch<12;pitch++){
        const letter=natural[pitch];
        const degree=letter?(DEGREE_LETTERS.indexOf(letter)-DEGREE_LETTERS.indexOf(question.root)+7)%7+1:null;
        const label=[store.settings.showLabels?letter:'',store.settings.showDegrees&&degree?String(degree):''].filter(Boolean).join(' · ');
        const node=el(letter?'button':'span',label,'fret-identify-note');
        if(store.settings.showColors&&degree){const colors=getIntervalColor(String(degree));node.style.background=degree===1?'#000':colors.fill;node.style.borderColor=colors.border;node.style.color=degree===1?'#fff':colors.text;}
        const accepted=question.answers.slice(0,index).includes(letter);
        if(accepted||feedback?.pitch===pitch){const correct=accepted||feedback.correct;node.style.background=correct?'#32CD32':'#ed5353';node.style.borderColor=correct?'#167326':'#a31515';node.style.color='#111';}
        const angle=circleAngle(pitch,store.settings);node.style.left=`${50+39*Math.cos(angle)}%`;node.style.top=`${50+39*Math.sin(angle)}%`;
        if(natural[pitch]){node.type='button';node.setAttribute('aria-label',natural[pitch]);node.addEventListener('click',()=>{if(solved)advance();else answer(pitch);});}
        else node.setAttribute('aria-hidden','true');
        circle.append(node);
    }
}
function advance(){if(active&&solved)round();}
function renderTitlePage(){cleanup();loadSettings();const root=el('div','','voice-leading');const start=el('button','Start practice');start.addEventListener('click',()=>{count=0;round();});root.append(el('h2','Degree Counting'),el('p',store.settings.mode==='patterns'?'Answer each degree with its natural note letter, in order. Tap letters or say the whole pattern.':'Find the letter for degree 2–7 of the given root. No accidentals.'),start);document.getElementById('game-content').replaceChildren(root);}
export default {configuration,continueRound:round,startRound(){loadSettings();count=0;return round();},renderTitlePage,cleanup,advance,repeatQuestion,handleNoteKey:answer,renderSettings};
function renderSettings(body){
    body.replaceChildren();
    sanitizeDegreeSettings(store.settings);
    renderCircleLayoutSetting(body,store.settings,()=>store.save(),paintCircle);
    renderDegreePatternSettings(body,store.settings,()=>store.save(),()=>{renderTitlePage();renderSettings(body);});
    for(const [key,title] of [['showColors','Show colors'],['showLabels','Show note labels'],['showDegrees','Show degree labels']]){
        const label=el('label','','note-region-limit-toggle'),input=el('input');input.type='checkbox';input.checked=store.settings[key];
        label.append(input,el('span',title));body.append(label);
        input.addEventListener('change',()=>{store.settings[key]=input.checked;store.save();paintCircle();});
    }
}
