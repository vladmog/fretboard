import {chordTone} from './helpers/chord-tone.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem:()=>null };
const { createIntervalVoice } = await import('../static/js/games/interval-voice.js');
const { unlockVoiceCue, playVoiceCue } = await import('../static/js/games/voice-cue.js');

test('correct feedback advances only on completion; wrong, partial, and touch-only answers do not',async()=>{
    globalThis.window = {addEventListener(){}};
    globalThis.document = {addEventListener(){}};
    const state = {currentRoot:'C',currentRootIndex:0,currentSemitone:4,activeMode:'root-to-interval',answered:false};
    const speech=[];let next=0, errors=0, successes=0;
    const controller={enabled:true,say:(text,after,beforeSpeech)=>speech.push({text,after,beforeSpeech})};
    const game = createIntervalVoice({getState:()=>state,question:()=>'',submit(){},next:()=>next++,restart(){},roundSounds(){},inputFactory:()=>controller,errorSound:async()=>{errors++;},positiveSound:async()=>{successes++;}});
    game.answer(4,()=>{state.answered=true;});
    assert.equal(next,0);assert.equal(speech[0].text,'');assert.doesNotMatch(speech[0].text,/Say next/);
    speech[0].after();assert.equal(next,1);
    state.answered=false;game.answer(7,()=>{});assert.equal(speech[1].text,'G is wrong.');assert.equal(speech[1].after,undefined);
    await speech[0].beforeSpeech();assert.equal(successes,1);
    assert.equal(speech[1].beforeSpeech,undefined);assert.equal(errors,0);
    state.activeMode='chord-builder';state.chordNotes=[0,4,7];state.currentDegreeIndex=0;
    game.answer(0,()=>{state.currentDegreeIndex++;});assert.equal(speech[2].after,undefined);assert.equal(speech[2].text,'');
    controller.enabled=false;game.answer(4,()=>{state.answered=true;});assert.equal(speech.length,3);assert.equal(next,1);
});

test('listening chime resumes interrupted audio and never plays a late cue after cancellation',async()=>{
    let audio;
    class FakeAudio {
        constructor(){audio=this;this.state='suspended';this.currentTime=10;this.tones=[];this.resumes=0;}
        async resume(){this.resumes++;this.state='running';}
        createOscillator(){const o={frequency:{},connect(){},disconnect(){},start:t=>{o.startTime=t;},stop:t=>{o.stopTime=t;}};this.tones.push(o);return o;}
        createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){}};}
    }
    globalThis.window={AudioContext:FakeAudio};
    unlockVoiceCue();audio.state='interrupted';
    assert.equal(await playVoiceCue(),true);assert.equal(audio.resumes,2);assert.equal(audio.tones.length,2);
    assert.ok(audio.tones[1].startTime>audio.tones[0].startTime);
    audio.state='suspended';assert.equal(await playVoiceCue(()=>false),true);assert.equal(audio.tones.length,2);
    audio.state='interrupted';audio.resume=async()=>{throw new Error('unavailable');};
    assert.equal(await playVoiceCue(),false);
});

test('spelling retry has only a neutral cue, no speech, grading, or advance',async()=>{
 globalThis.window={addEventListener(){}};globalThis.document={addEventListener(){}};
 let callbacks,cues=0,submitted;
 const calls=[];
 const controller={enabled:true,say:(...args)=>calls.push(args)};
 const game=createIntervalVoice({getState:()=>({currentRootIndex:0}),question:()=>'',submit:(...args)=>submitted=args,next(){throw Error('Must not advance');},restart(){},roundSounds(){},inputFactory:options=>(callbacks=options,controller),spellingSound:()=>cues++});
 callbacks.onAnswer(6,'Gb');assert.deepEqual(submitted,[6,6,'Gb']);
 game.retrySpelling();assert.equal(calls.length,1);assert.equal(calls[0][0],'');assert.equal(calls[0][1],undefined);
 await calls[0][2](()=>true);assert.equal(cues,1);
});

test('spoken batches give ordered sound-only feedback and apply only an entirely correct phrase',async()=>{
 globalThis.window={addEventListener(){}};globalThis.document={addEventListener(){}};
 const state={currentRoot:'A',currentRootIndex:9,currentChordType:'maj',activeMode:'chord-builder',chordNotes:[9,1,4],currentDegreeIndex:0,answered:false};
 let callbacks,game,next=0;const calls=[],cues=[],submissions=[];
 const controller={enabled:true,say:(...args)=>calls.push(args)};
 game=createIntervalVoice({getState:()=>state,strictAccidentals:()=>true,question:()=>'',
  submit:(note)=>game.answer(note,()=>{submissions.push(note);state.currentDegreeIndex++;state.answered=state.currentDegreeIndex===3;}),next:()=>next++,restart(){},roundSounds(){},
  inputFactory:o=>(callbacks=o,controller),positiveSound:()=>cues.push('correct'),chordSound:notes=>{cues.push(notes);return 600;},spellingSound:()=>cues.push('spelling'),errorSound:()=>cues.push('wrong'),wait:async()=>{}});
 assert.equal(callbacks.acceptsSequence(),true);
 callbacks.onSequence([{note:9,spelling:'A'},{note:1,spelling:'Db'},{note:5,spelling:'F'}]);
 assert.deepEqual(submissions,[]);assert.equal(state.hadMistake,true);assert.equal(calls.length,1);assert.equal(calls[0][0],'');assert.equal(calls[0][1],undefined);
 await calls[0][2](()=>true);assert.deepEqual(cues,['correct','spelling','wrong']);
 cues.length=0;calls.length=0;state.hadMistake=false;
 callbacks.onSequence([{note:9,spelling:'A'},{note:1,spelling:'Db'},{note:4,spelling:'E'}]);
 assert.equal(state.hadMistake,false);assert.equal(state.currentDegreeIndex,0);
 await calls[0][2](()=>false);assert.deepEqual(cues,[]);
 calls.length=0;
 callbacks.onSequence([{note:9,spelling:'A'},{note:1,spelling:'C#'},{note:4,spelling:'E'}]);
 assert.deepEqual(submissions,[9,1,4]);assert.equal(calls.length,1);assert.equal(state.answered,true);assert.equal(next,0);
 await calls[0][2](()=>true);calls[0][1]();assert.equal(next,1);assert.deepEqual(cues,[['A','C#','E']]);
});

test('snapshot-based games advance after correct voice answers without a next command',()=>{
 globalThis.window={addEventListener(){}};globalThis.document={addEventListener(){}};
 let answered=false,next=0,callbacks,game;const calls=[];
 const controller={enabled:true,say:(...args)=>calls.push(args)};
 game=createIntervalVoice({getState:()=>({activeMode:'scale-builder',currentRoot:'C',currentRootIndex:0,scaleNotes:[4],currentDegreeIndex:0,answered,inputLocked:false}),question:()=>'',submit:note=>game.answer(note,()=>{answered=note===4;}),next:()=>{next++;answered=false;},restart(){},roundSounds(){},inputFactory:o=>(callbacks=o,controller)});
 callbacks.onAnswer(5,'F');assert.equal(calls.at(-1)[1],undefined);assert.equal(next,0);
 callbacks.onAnswer(4,'E');assert.equal(calls.at(-1)[0],'');assert.equal(typeof calls.at(-1)[1],'function');assert.equal(next,0);
 calls.at(-1)[1]();assert.equal(next,1);assert.equal(answered,false);
 controller.enabled=false;const before=calls.length;callbacks.onAnswer(4,'E');assert.equal(calls.length,before);assert.equal(next,1);
});

test('degree patterns accept a whole spoken phrase and advance with snapshot state',()=>{
 globalThis.window={addEventListener(){}};globalThis.document={addEventListener(){}};
 let index=0,next=0,mistakes=0,callbacks,game;const calls=[];
 const controller={enabled:true,say:(...args)=>calls.push(args)};
 game=createIntervalVoice({getState:()=>({activeMode:'scale-builder',currentRoot:'D',currentRootIndex:2,scaleNotes:[2,5,9],currentDegreeIndex:index,answered:index===3,inputLocked:false}),question:()=>'',onSequenceMistake:()=>mistakes++,submit:note=>game.answer(note,()=>index++),next:()=>next++,restart(){},roundSounds(){},inputFactory:o=>(callbacks=o,controller)});
 callbacks.onSequence([{note:2,spelling:'D'},{note:7,spelling:'G'},{note:9,spelling:'A'}]);
 assert.equal(index,0);assert.equal(mistakes,1);assert.equal(calls.at(-1)[1],undefined);
 callbacks.onSequence([{note:2,spelling:'D'},{note:5,spelling:'F'},{note:9,spelling:'A'}]);
 assert.equal(index,3);assert.equal(typeof calls.at(-1)[1],'function');calls.at(-1)[1]();assert.equal(next,1);
});

test('only a complete one-shot answer gets chord feedback, with cancellation and mute respected',async()=>{
 const {gameState}=await import('../static/js/games/session.js');
 globalThis.window={addEventListener(){}};globalThis.document={addEventListener(){}};
 for(const scenario of [
  {mode:'chord-builder',start:0,count:3,chord:true},
  {mode:'scale-builder',start:0,count:3,chord:true},
  {mode:'chord-builder',start:1,count:2,chord:false},
  {mode:'scale-builder',start:0,count:2,chord:false}
 ]){
  let index=scenario.start,callbacks,game;const calls=[],events=[];
  const all=[0,4,7],names=['C','E','G'];
  const controller={enabled:true,say:(...args)=>calls.push(args)};
  game=createIntervalVoice({getState:()=>({currentRoot:'C',currentRootIndex:0,activeMode:scenario.mode,chordNotes:all,scaleNotes:all,currentDegreeIndex:index,answered:index===3}),question:()=>'',submit:note=>game.answer(note,()=>index++),next:()=>events.push('next'),restart(){},roundSounds(){},inputFactory:o=>(callbacks=o,controller),chordSound:notes=>{events.push(notes.join(''));return 600;},positiveSound:()=>events.push('bell'),wait:async ms=>events.push(ms)});
  callbacks.onSequence(all.slice(scenario.start,scenario.start+scenario.count).map((note,i)=>({note,spelling:names[scenario.start+i]})));
  const [,after,cue]=calls.at(-1);
  await cue(()=>false);assert.deepEqual(events,[]);
  gameState.soundEnabled=false;await cue(()=>true);assert.deepEqual(events,[]);gameState.soundEnabled=true;
  await cue(()=>true);
  assert.deepEqual(events,scenario.chord?['CEG',600]:['bell',750,'bell',750]);
  if(index===3){assert.equal(typeof after,'function');after();assert.equal(events.at(-1),'next');}else assert.equal(after,undefined);
 }
});

test('default one-shot feedback uses the normal live chord settings, not a fixed simultaneous cue',async()=>{
 const Sound=await import('../static/js/core/sound.js');
 const {configureNativePlayback}=await import('../static/js/core/native-playback.js');
 const original={...Sound.getParams()},messages=[];globalThis.Tone=chordTone();
 globalThis.window={addEventListener(){}};globalThis.document={addEventListener(){}};
 globalThis.webkit={messageHandlers:{instrument:{postMessage:m=>messages.push(m)}}};configureNativePlayback(true);
 try{
  for(const delay of [0.08,0.155]){
   Sound.setParam('strumDelay',delay);Sound.setParam('noteDuration',0.9);
   let callbacks,index=0;const calls=[],waits=[];
   const controller={enabled:true,say:(...args)=>calls.push(args)};
   createIntervalVoice({getState:()=>({currentRoot:'C',currentRootIndex:0,activeMode:'chord-builder',chordNotes:[0,4,7],currentDegreeIndex:index,answered:index===3}),question:()=>'',submit:()=>index++,next(){},restart(){},roundSounds(){},inputFactory:o=>(callbacks=o,controller),wait:async ms=>waits.push(ms)});
   callbacks.onSequence([{note:0,spelling:'C'},{note:4,spelling:'E'},{note:7,spelling:'G'}]);
   await calls.at(-1)[2](()=>true);
   const feedback=messages.at(-1);
   assert.equal(feedback.action,'rendered-chord');const graph=Tone.graphs.at(-1);
   assert.deepEqual(graph.events.map(n=>n.at),[0,delay,delay*2]);
   assert.ok(graph.events.every(n=>n.duration===0.9));
   assert.equal(graph.synth.options.oscillator.type,Sound.getParams().oscillatorType);
   assert.deepEqual(waits,[(delay*2+0.9+original.release+(original.reverbWet>0?original.reverbDecay+0.05:0.05))*1000]);
  }
 }finally{
  for(const [key,value] of Object.entries(original))Sound.setParam(key,value);
  configureNativePlayback(false);delete globalThis.webkit;
 }
});

test('phrase completion count follows remaining builder slots, not their correct pitches',()=>{
 globalThis.window={addEventListener(){}};globalThis.document={addEventListener(){}};
 let options;const state={activeMode:'chord-builder',chordNotes:[0,4,7],currentDegreeIndex:0,answered:false};
 createIntervalVoice({getState:()=>state,inputFactory:o=>(options=o,{enabled:false})});
 assert.equal(options.expectedNoteCount(),3);
 state.currentDegreeIndex=1;assert.equal(options.expectedNoteCount(),2);
 state.answered=true;assert.equal(options.expectedNoteCount(),0);
 state.answered=false;state.activeMode='scale-builder';state.scaleNotes=[0,2,4,5,7,9,11];assert.equal(options.expectedNoteCount(),6);
 state.activeMode='root-to-interval';assert.equal(options.expectedNoteCount(),0);
});
