import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSpokenChord} from '../static/js/core/spoken-chord-answer.js';
import {chordQualityOptions} from '../static/js/core/scale-chord-drills.js';
import {createVoiceInput} from '../static/js/games/voice-input.js';
test('combined chord answers preserve codewords, accidentals and quality',()=>{
 const options=chordQualityOptions(4);
 assert.deepEqual(parseSpokenChord('Charlie sharp minor seventh',options),{root:1,spelling:'C#',quality:'0,3,7,10'});
 assert.deepEqual(parseSpokenChord('Charlie sharp half diminished seventh',options),{root:1,spelling:'C#',quality:'0,3,6,10'});
 assert.deepEqual(parseSpokenChord('Beta flat major seventh',options),{root:10,spelling:'Bb',quality:'0,4,7,11'});
 for(const word of ['Apple','Americana','Avocado'])assert.deepEqual(parseSpokenChord(word+' minor seventh',options),{root:9,spelling:'A',quality:'0,3,7,10'});
 assert.deepEqual(parseSpokenChord('Delta flat',options),{root:1,spelling:'Db'});
 assert.deepEqual(parseSpokenChord('Alpha double sharp',options),{root:11,spelling:'A##'});
 assert.deepEqual(parseSpokenChord('minor seventh',options),{quality:'0,3,7,10'});
 for(const phrase of ['major','I think maybe','C or D',''])assert.equal(parseSpokenChord(phrase,options),null);
 assert.deepEqual(parseSpokenChord('repeat',options),{command:'repeat'});
});
test('all displayed qualities parse alone and with a codeword root',()=>{
 for(const size of [3,4,5,6,7])for(const option of chordQualityOptions(size)){
  assert.deepEqual(parseSpokenChord(option.label,chordQualityOptions(size)),{quality:option.quality});
  assert.deepEqual(parseSpokenChord('Charlie sharp '+option.label,chordQualityOptions(size)),{root:1,spelling:'C#',quality:option.quality});
 }
});
test('phrase callback uses the displayed final transcript once and ignores hidden alternatives',()=>{
 let recognition;const received=[];
 class Recognition{constructor(){recognition=this;}start(){}abort(){}}
 const voice=createVoiceInput({Recognition,onStatus:()=>{},cancelSpeech:()=>{},onPhrase:text=>received.push(text),isHidden:()=>false,onListening:()=>{}});
 voice.start();
 const callback=recognition.onresult;
 const result=[{transcript:'Charlie sharp minor seventh'},{transcript:'Delta major seventh'}];
 callback({resultIndex:0,results:[result]});assert.deepEqual(received,[]);
 result.isFinal=true;callback({resultIndex:0,results:[result]});callback({resultIndex:0,results:[result]});
 assert.deepEqual(received,['Charlie sharp minor seventh']);voice.stop();
});
