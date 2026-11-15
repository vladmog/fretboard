import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSpokenAnswer,parseSpokenSequence,resolveSpokenAlternatives} from '../static/js/core/spoken-answer.js';
test('direct names, musical spellings, and bounded homophones agree',()=>{
 for(const [text,spelling,note] of [['sea sharp','C#',1],['see flat','Cb',11],['C-sharp','C#',1],['C#','C#',1],['Bb','Bb',10],['E♭','Eb',3],['bee flat','Bb',10],['eff sharp','F#',6],['gee','G',7],['dee','D',2],['ee','E',4],['C##','C##',2],['Bbb','Bbb',9]]){
  assert.deepEqual(resolveSpokenAlternatives([{transcript:text}],{preserveSpelling:true}),{note,spelling},text);
 }
 assert.deepEqual(parseSpokenAnswer('B'),{note:11});assert.deepEqual(parseSpokenAnswer('D'),{note:2});
 assert.equal(parseSpokenAnswer('B or D'),null);
});
test('natural-name sequences preserve order, punctuation and accidentals without answer bias',()=>{
 const notes=parseSpokenSequence('C,E,G');assert.deepEqual(notes.map(n=>n.spelling),['C','E','G']);
 assert.deepEqual(parseSpokenSequence('sea, eff sharp, bee flat').map(n=>n.spelling),['C','F#','Bb']);
 assert.deepEqual(parseSpokenSequence('Charlie Foxtrot sharp Bravo flat').map(n=>n.spelling),['C','F#','Bb']);
 assert.deepEqual(parseSpokenSequence('B D B D').map(n=>n.note),[11,2,11,2]);
 for(const text of ['repeat','pause','next','yes','no','maybe C or D'])assert.equal(parseSpokenSequence(text),null);
});

test('observed hey transcript maps to A only within note grammar',()=>{
 assert.deepEqual(resolveSpokenAlternatives([{transcript:'hey'}],{preserveSpelling:true}),{note:9,spelling:'A'});
 assert.deepEqual(parseSpokenSequence('hey C E flat').map(n=>n.spelling),['A','C','Eb']);
 for(const text of ['hey there','hey how are you','they','say'])assert.equal(resolveSpokenAlternatives([{transcript:text}]),null);
});

test('standalone modifiers are not note answers',()=>{for(const text of ['sharp','flat','double flat','double sharp'])assert.equal(resolveSpokenAlternatives([{transcript:text}]),null);});
