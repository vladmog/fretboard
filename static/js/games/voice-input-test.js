import {spokenModifier} from '../core/voice-benchmark.js';
import {createVoiceBenchmarkPanel} from './voice-benchmark-panel.js';
import {createVoiceInput} from './voice-input.js';
import {hasNativeVoiceInput,NativeVoiceRecognition,setNativeVoiceSession} from '../core/native-voice-input.js';
import {unlockVoiceCue,playVoiceCue,nativeListeningCue} from './voice-cue.js';
import {CHROMATIC_NOTES,FLAT_NOTES} from '../core/music-theory.js';
import * as Voice from './voice.js';

export function createVoiceInputTest(inputFactory=createVoiceInput){
 let controller,active=false,root,circle,heard,interpreted,status,toggle,historyList;
 let samples=[],selected=[],benchmark;
 const el=(tag,text='',cls='')=>{const node=document.createElement(tag);node.textContent=text;node.className=cls;return node;};
 const transport=()=>hasNativeVoiceInput()?'iPhone native speech':'Browser speech';
 function paint(){
  if(!circle)return;circle.replaceChildren();
  for(let note=0;note<12;note++){
   const label=CHROMATIC_NOTES[note]===FLAT_NOTES[note]?CHROMATIC_NOTES[note]:`${CHROMATIC_NOTES[note]} / ${FLAT_NOTES[note]}`;
   const marker=el('span',label,'fret-identify-note');marker.dataset.noteIndex=String(note);
   const matches=selected.map((item,i)=>item.note===note?i+1:null).filter(Boolean);
   marker.classList.toggle('voice-test-heard',matches.length>0);marker.setAttribute('aria-label',label+(matches.length?' heard':''));
   const angle=(note*30-90)*Math.PI/180;marker.style.left=`${50+39*Math.cos(angle)}%`;marker.style.top=`${50+39*Math.sin(angle)}%`;
   if(matches.length&&selected.length>1)marker.append(el('small',matches.join(', '),'voice-test-order'));
   circle.append(marker);
  }
 }
 function result(data){
  if(!active)return;
  benchmark?.record(data);
  const modifier=spokenModifier(data.transcript);
  const answer=data.answer,notes=data.sequence||(answer?.note!==undefined?[{note:answer.note,spelling:answer.spelling}]:[]);
  selected=notes;
  const meaning=modifier || (data.sequence?notes.map(n=>n.spelling).join(' → '):answer?.command?`Command: ${answer.command}`:answer?.confirm!==undefined?`Confirmation requested: ${answer.spelling||answer.label}`:notes.length?notes[0].spelling:'Not understood');
  heard.textContent=data.transcript||'—';interpreted.textContent=meaning;paint();
  samples.push({transcript:data.transcript,interpreted:meaning,engine:transport()});samples=samples.slice(-30);
  historyList.replaceChildren(...samples.slice().reverse().map(row=>el('li',`${row.transcript} → ${row.interpreted}`)));
  if(modifier){again();return true;}
 }
 function again(){if(active&&controller.enabled)controller.say('');}
 function cleanup(){active=false;controller?.stop();setNativeVoiceSession(false);Voice.cancel();}
 function start(){
  cleanup();active=true;selected=[];
  root=el('div','','game-play-area voice-input-test');root.append(el('h2','Voice Input Test'));
  circle=el('div','','fret-identify-circle voice-test-circle');circle.setAttribute('aria-label','Recognized notes on the chromatic circle');root.append(circle);paint();
  heard=el('p','—','voice-test-transcript');interpreted=el('p','—','voice-test-interpretation');interpreted.setAttribute('role','status');
  const readout=el('div','','voice-test-readout');readout.append(el('span','Heard','settings-hint'),heard,el('span','Interpreted as','settings-hint'),interpreted);root.append(readout);
  status=el('p','Ready','settings-hint');toggle=el('button','Start listening','game-setting-btn');toggle.type='button';
  const details=el('details','','voice-test-history'),summary=el('summary','Recent attempts');historyList=el('ol');details.append(summary,historyList);
  const clear=el('button','Clear','game-setting-btn');clear.type='button';clear.addEventListener('click',()=>{samples=[];selected=[];heard.textContent='—';interpreted.textContent='—';historyList.replaceChildren();paint();});
  const actions=el('div','','voice-test-actions');actions.append(toggle,clear);benchmark=createVoiceBenchmarkPanel(transport);root.append(actions,status,details,benchmark.element);document.getElementById('game-content').replaceChildren(root);
  const recognition=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
  controller=inputFactory({
   Recognition:function(){const Type=hasNativeVoiceInput()?NativeVoiceRecognition:recognition;if(!Type)throw Error('Speech unavailable');return new Type();},
   isHidden:()=>document.hidden&&!hasNativeVoiceInput(),acceptsSequence:()=>true,onInterpretation:result,
   speak:(text,done)=>Voice.speak(text,done,{force:true}),cancelSpeech:Voice.cancel,
   onListening:valid=>hasNativeVoiceInput()?nativeListeningCue(valid):playVoiceCue(valid),
   onStatus:({message,enabled})=>{setNativeVoiceSession(enabled);status.textContent=message;toggle.textContent=enabled?'Pause listening':'Start listening';},
   onAnswer:(note,spelling)=>{selected=[{note,spelling}];paint();again();},onSequence:notes=>{selected=notes;paint();again();},onCommand:again
  });
  toggle.addEventListener('click',()=>{if(controller.enabled)controller.pause();else{unlockVoiceCue();controller.start();}});
  // Start is an explicit user gesture; permission is requested only after this tap.
  unlockVoiceCue();controller.start();return true;
 }
 function renderTitlePage(){cleanup();const page=el('div','','game-title-page');const button=el('button','Start test','game-start-btn');button.addEventListener('click',start);page.append(el('h1','Voice Input Test'),el('p','Say notes or a sequence. See the transcript, interpreted spelling, and highlighted pitches. No answers are graded.'),button);document.getElementById('game-content').replaceChildren(page);}
 if(typeof document!=='undefined'){
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&!hasNativeVoiceInput())controller?.pause();});
  document.addEventListener('native-voice-stopped',event=>{if(active)controller?.pause(event.detail?.message);});
 }
 return {renderTitlePage,startRound:start,cleanup,pauseVoice:()=>controller?.pause(),renderSettings:body=>body.replaceChildren(el('p','Free voice testing. All notes and spellings are accepted as input; nothing is scored.'))};
}
export default createVoiceInputTest();
