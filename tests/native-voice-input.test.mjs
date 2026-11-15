import test from 'node:test';
import assert from 'node:assert/strict';
import {configureNativeVoiceInput,hasNativeVoiceInput,setNativeVoiceSession,NativeVoiceRecognition,receiveNativeVoiceEvent} from '../static/js/core/native-voice-input.js';
import {createVoiceInput} from '../static/js/games/voice-input.js';

test('native bridge preserves final phrases and discards canceled or expired recognition events',()=>{
 const messages=[];globalThis.webkit={messageHandlers:{instrument:{postMessage:m=>messages.push(m)}}};
 configureNativeVoiceInput(true);assert.equal(hasNativeVoiceInput(),true);
 setNativeVoiceSession(true);setNativeVoiceSession(true);assert.equal(messages.length,1);
 const first=new NativeVoiceRecognition();let starts=0;const results=[],errors=[];
 first.onstart=()=>starts++;first.onresult=e=>results.push(e.results[0]);first.onerror=e=>errors.push(e.error);
 first.start();const id=messages.at(-1).id;
 receiveNativeVoiceEvent({id,event:'start'});assert.equal(starts,1);
 receiveNativeVoiceEvent({id,event:'result',transcript:'Alpha Charlie Echo flat',final:false});
 receiveNativeVoiceEvent({id,event:'result',transcript:'Alpha Charlie Echo flat',final:true});
 assert.equal(results[0].isFinal,false);assert.equal(results[1].isFinal,true);assert.equal(results[1][0].transcript,'Alpha Charlie Echo flat');
 receiveNativeVoiceEvent({id,event:'result',transcript:'Alpha',final:true,expiresAt:Date.now()-1});assert.deepEqual(errors,['no-speech']);assert.equal(results.length,2);
 first.abort();receiveNativeVoiceEvent({id,event:'result',transcript:'Bravo',final:true});assert.equal(results.length,2);
 setNativeVoiceSession(false);assert.equal(messages.at(-1).enabled,false);
 configureNativeVoiceInput(false);assert.equal(hasNativeVoiceInput(),false);delete globalThis.webkit;
});

test('native controller continues while hidden and excludes prompt-time or late answers',()=>{
 const messages=[],timers=new Map(),answers=[];let counter=0;
 globalThis.webkit={messageHandlers:{instrument:{postMessage:m=>messages.push(m)}}};configureNativeVoiceInput(true);
 const voice=createVoiceInput({Recognition:NativeVoiceRecognition,isHidden:()=>!hasNativeVoiceInput(),speak(){},cancelSpeech(){},onStatus:({enabled})=>setNativeVoiceSession(enabled),onAnswer:n=>answers.push(n),onSequence:notes=>answers.push(notes.map(n=>n.note)),acceptsSequence:()=>true,onCommand(){},onListening:()=>true,setTimer:(fn,ms)=>{const id=++counter;timers.set(id,{fn,ms});return id;},clearTimer:id=>timers.delete(id)});
 voice.start();const first=messages.at(-1).id;
 receiveNativeVoiceEvent({id:first,event:'start'});
 receiveNativeVoiceEvent({id:first,event:'result',transcript:'Alpha Charlie Echo flat',final:true});
 assert.deepEqual(answers,[[9,0,3]]);
 voice.say('next question');receiveNativeVoiceEvent({id:first,event:'result',transcript:'Bravo',final:true});assert.equal(answers.length,1);
 voice.pause();assert.equal(messages.at(-1).enabled,false);assert.equal(voice.enabled,false);
 configureNativeVoiceInput(false);delete globalThis.webkit;
});
