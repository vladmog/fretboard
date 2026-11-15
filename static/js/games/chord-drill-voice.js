import {createVoiceInput} from './voice-input.js';
import {parseSpokenChord} from '../core/spoken-chord-answer.js';
import {hasNativeVoiceInput,NativeVoiceRecognition,setNativeVoiceSession} from '../core/native-voice-input.js';
import {unlockVoiceCue,playVoiceCue,nativeListeningCue,playPositiveCue} from './voice-cue.js';
import {playError,playSpellingRetry,playChord,getParams} from '../core/sound.js';
import {gameState} from './session.js';
import * as Voice from './voice.js';
export function createChordDrillVoice({getOptions,submit,question,next,isSolved,inputFactory=createVoiceInput}){
 let button,label;
 const controller=inputFactory({
  Recognition:function(){const Type=hasNativeVoiceInput()?NativeVoiceRecognition:(window.SpeechRecognition||window.webkitSpeechRecognition);if(!Type)throw Error('Unavailable');return new Type();},
  isHidden:()=>document.hidden&&!hasNativeVoiceInput(),
  speak:(text,done)=>Voice.speak(text,done,{force:true}),cancelSpeech:Voice.cancel,
  onListening:valid=>hasNativeVoiceInput()?nativeListeningCue(valid):playVoiceCue(valid),
  onStatus({message,enabled}){setNativeVoiceSession(enabled);if(button)button.textContent=enabled?'Pause voice':'Start voice answers';if(label)label.textContent=message;},
  onPhrase(text){
   const parsed=parseSpokenChord(text,getOptions());
   if(parsed?.command==='pause'){controller.pause();return;}
   if(parsed?.command==='repeat'){controller.say(question());return;}
   if(parsed?.command==='next'){if(isSolved())next();else controller.say(question());return;}
   if(!parsed){controller.say('Say the note, the chord quality, or both.');return;}
   const result=submit(parsed);
   if(result.outcome==='need-root'){controller.say('Say the chord root first, or say the root and quality together.');return;}
   if(result.outcome==='need-quality'){controller.say('Say the chord quality.');return;}
   const correct=result.outcome==='correct';
   controller.say('',correct?next:undefined,async valid=>{
    if(!gameState.soundEnabled||!valid())return;
    if(correct){const ms=await playChord(result.notes,3,undefined,{isCurrent:valid,completion:'strum'});if(valid())await new Promise(r=>setTimeout(r,ms||0));}
    else {if(result.outcome==='spelling')await playSpellingRetry(valid);else if(result.outcome==='root')await playPositiveCue(valid);else await playError(valid);await new Promise(r=>setTimeout(r,750));}
   },false,Math.max(3000,(getParams().noteDuration+getParams().release+getParams().reverbDecay+7*getParams().strumDelay)*1000+15000),correct?250:450);
  }
 });
 const hidden=()=>{if(document.hidden&&!hasNativeVoiceInput()&&controller.enabled)controller.pause();};
 const stopped=()=>{if(controller.enabled)controller.pause();};
 return {
  mount(host){
   const box=document.createElement('div');box.className='chord-drill-voice';button=document.createElement('button');button.type='button';button.className='game-setting-btn';button.textContent=controller.enabled?'Pause voice':'Start voice answers';
   label=document.createElement('p');label.setAttribute('role','status');label.textContent=controller.enabled?'Listening':'Voice answers off';
   button.addEventListener('click',()=>{if(controller.enabled)controller.pause();else{unlockVoiceCue();controller.start();}});box.append(button,label);host.append(box);
   document.addEventListener('visibilitychange',hidden);document.addEventListener('native-voice-stopped',stopped);
  },
  announce(){if(controller.enabled)controller.say(question());else Voice.speak(question());},
  pause(){if(controller.enabled)controller.pause();},
  stop(){controller.stop();setNativeVoiceSession(false);document.removeEventListener('visibilitychange',hidden);document.removeEventListener('native-voice-stopped',stopped);button=label=null;}
 };
}
