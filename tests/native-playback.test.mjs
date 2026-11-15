import {chordTone} from './helpers/chord-tone.mjs';
globalThis.Tone=chordTone();
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {configureNativeSpeech,getNativeVoices,configureNativePlayback,nativePlayback,nativeSpeech,finishNativeSpeech,cancelNativeSpeech} from '../static/js/core/native-playback.js';
import * as Sound from '../static/js/core/sound.js';

test('native playback is opt-in, completes speech once and cancels stale callbacks',()=>{
 const messages=[];globalThis.webkit={messageHandlers:{instrument:{postMessage:m=>messages.push(m)}}};
 try{
  configureNativePlayback(false);assert.equal(nativePlayback({action:'notes'}),false);assert.equal(messages.length,0);
  configureNativePlayback(true);let completed=0;
  assert.equal(nativeSpeech('C major',{volume:0.5},()=>completed++),true);
  const id=messages.at(-1).id;assert.equal(messages.at(-1).volume,0.5);
  finishNativeSpeech(id,true);finishNativeSpeech(id,true);assert.equal(completed,1);
  nativeSpeech('D major',{},()=>completed++);const stale=messages.at(-1).id;cancelNativeSpeech();finishNativeSpeech(stale,false);assert.equal(completed,1);
 }finally{configureNativePlayback(false);delete globalThis.webkit;}
});
test('native musical cues preserve octave, intervals, chord timing and volume',async()=>{
 const messages=[];globalThis.webkit={messageHandlers:{instrument:{postMessage:m=>messages.push(m)}}};configureNativePlayback(true);
 try{
  Sound.setNoteLevel(2);await Sound.playNote('Eb',2);assert.equal(messages.at(-1).notes[0].midi,39);assert.ok(messages.at(-1).volume>0.5);
  await Sound.playInterval('B','D',3,3);assert.deepEqual(messages.at(-1).notes.map(n=>n.midi),[59,62]);
  await Sound.playChord(['C2','E2','G2']);assert.equal(messages.at(-1).action,'rendered-chord');assert.deepEqual(Tone.graphs.at(-1).events.map(n=>n.note),['C2','E2','G2']);assert.ok(Tone.graphs.at(-1).events[2].at>0);
  await Sound.playArpeggio(['C','E','G']);assert.equal(messages.at(-1).notes.length,3);
  await Sound.playError();assert.equal(messages.at(-1).action,'error-buzz');assert.equal(messages.at(-1).volume,0.5);
  await Sound.playSuccess();assert.equal(messages.at(-1).cue,'bell');assert.equal(messages.at(-1).notes.length,1);
  const count=messages.length;await Sound.playSuccess(()=>false);assert.equal(messages.length,count);
  Sound.setNoteLevel(0);await Sound.playNote('C',3);assert.equal(messages.at(-1).volume,0);
 }finally{Sound.setNoteLevel(1);configureNativePlayback(false);delete globalThis.webkit;}
});

test('native speech works without enabling background musical playback',()=>{
 const messages=[];globalThis.webkit={messageHandlers:{instrument:{postMessage:m=>messages.push(m)}}};
 try {
  configureNativePlayback(false);
  configureNativeSpeech([{voiceURI:'native-test',name:'Test Enhanced',lang:'en-US'}]);
  assert.equal(getNativeVoices()[0].voiceURI,'native-test');
  assert.equal(nativePlayback({action:'notes'}),false);
  assert.equal(nativeSpeech('C major',{voiceURI:'native-test'},()=>{}),true);
  assert.equal(messages.at(-1).voiceURI,'native-test');
  cancelNativeSpeech();assert.equal(messages.at(-1).action,'cancel-speech');
 } finally {configureNativeSpeech(null);delete globalThis.webkit;}
});

test('spoken answer chord sounds simultaneously and does not change ordinary strum settings',async()=>{
 const messages=[];globalThis.webkit={messageHandlers:{instrument:{postMessage:m=>messages.push(m)}}};configureNativePlayback(true);
 try{
  const original=Sound.getParams().strumDelay;
  const duration=await Sound.playChord(['A','C#','E'],3,undefined,{isCurrent:()=>true,strumDelay:0,duration:0.6});
  assert.ok(duration>=600);assert.equal(messages.at(-1).action,'rendered-chord');assert.deepEqual(Tone.graphs.at(-1).events.map(n=>n.at),[0,0,0]);
  assert.deepEqual(Tone.graphs.at(-1).events.map(n=>n.note),['A3','C#4','E4']);
  assert.equal(Sound.getParams().strumDelay,original);
  const count=messages.length;
  await Sound.playChord(['C','E','G'],3,undefined,{isCurrent:()=>false,strumDelay:0,duration:0.6});assert.equal(messages.length,count);
 }finally{configureNativePlayback(false);delete globalThis.webkit;}
});
