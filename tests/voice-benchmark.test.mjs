import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceBenchmarkCases,scoreVoiceTrial,summarizeVoiceTrials} from '../static/js/core/voice-benchmark.js';
import {resolveSpokenAlternatives,parseSpokenSequence} from '../static/js/core/spoken-answer.js';
import {spokenPrompt} from '../static/js/core/spoken-prompt.js';
test('guided benchmark distinguishes wrong letters, missing answers, and false accepts',()=>{
 const wrong=scoreVoiceTrial(['B'],{answer:{note:2,spelling:'D'}});
 assert.equal(wrong.exact,false);
 const missing=scoreVoiceTrial(['A'],{});assert.equal(missing.miss,true);
 const falseAccept=scoreVoiceTrial([],{answer:{note:9,spelling:'A'}});assert.equal(falseAccept.falseAccept,true);
 assert.deepEqual(summarizeVoiceTrials([wrong,missing,falseAccept]),{attempts:3,exact:0,misses:1,falseAccepts:1,substitutions:1});
 assert.equal(voiceBenchmarkCases.length,11);
});
test('observed hey transcript maps to A only within note grammar',()=>{
 assert.deepEqual(resolveSpokenAlternatives([{transcript:'hey'}],{preserveSpelling:true}),{note:9,spelling:'A'});
 assert.deepEqual(parseSpokenSequence('hey C E flat').map(n=>n.spelling),['A','C','Eb']);
 for(const text of ['hey there','hey how are you','they','say'])assert.equal(resolveSpokenAlternatives([{transcript:text}]),null);
});
test('all shared speech paths receive lowercase isolated note letters',()=>{
 assert.equal(spokenPrompt('C'),'c');assert.equal(spokenPrompt('A C sharp E flat'),'a c sharp e flat');
 assert.equal(spokenPrompt('C is correct. Degree two.'),'c is correct. Degree two.');
});

test('short vocabulary check scores standalone modifiers without turning them into notes',()=>{
 assert.deepEqual(voiceBenchmarkCases.map(item=>item.say),['A','B','C','D','E','F','G','sharp','flat','double flat','double sharp']);
 for(const phrase of ['sharp','flat','double flat','double sharp']){
  assert.equal(scoreVoiceTrial([phrase],{transcript:phrase+'.'}).exact,true);
  assert.equal(resolveSpokenAlternatives([{transcript:phrase}]),null);
 }
 assert.equal(scoreVoiceTrial(['sharp'],{transcript:'flat'}).exact,false);
 assert.equal(scoreVoiceTrial(['double sharp'],{transcript:'sharp'}).exact,false);
});
