import {test} from 'node:test';
import assert from 'node:assert/strict';
import {phraseChord} from '../static/js/core/phrase-chord.js';
test('G7 has dominant quality and degree five relative to C',()=>{
 const result=phraseChord([43,47,50,53],0);const chord=result.matches.find(c=>c.symbol==='G7');
 assert.ok(chord);assert.equal(chord.degree,7);assert.equal(chord.type,'7');
 assert.equal(phraseChord([43,47,50,53],7).matches[0].degree,0);
});
test('rolling four events include repeated notes and match complete triads',()=>{
 const result=phraseChord([37,48,52,55,60],0);
 assert.deepEqual(result.recent,[48,52,55,60]);assert.ok(result.matches.some(c=>c.symbol==='C'));
 assert.ok(!result.matches.some(c=>c.symbol==='Cmaj7'));
 assert.ok(phraseChord([48,52,55],0).matches.some(c=>c.symbol==='C' && !c.shell));
});
test('ambiguous sets show alternatives and unrelated notes do not invent a chord',()=>{
 const result=phraseChord([48,52,55,57],0);
 assert.ok(result.matches.some(c=>c.symbol==='C6'));assert.ok(result.matches.some(c=>c.symbol==='Am7'));
 assert.equal(result.matches[0].root,'C');
 assert.equal(phraseChord([48,49,50,51],0).matches.length,0);
});

test('root-third-seventh shells work after three notes and preserve ambiguity',()=>{
 for(const [notes,symbol] of [[[48,52,59],'Cmaj7'],[[48,52,58],'C7'],[[48,51,58],'Cm7']]){
  const chord=phraseChord(notes,0).matches.find(c=>c.symbol===symbol);
  assert.ok(chord?.shell);assert.equal(chord.degree,0);
 }
 assert.ok(phraseChord([48,51,58],0).matches.some(c=>c.symbol==='Cm7b5'&&c.shell));
 assert.ok(phraseChord([48,52,59,60],0).matches.some(c=>c.symbol==='Cmaj7'&&c.shell));
 assert.ok(!phraseChord([48,52,55],0).matches.some(c=>c.symbol==='Cmaj7'));
 assert.equal(phraseChord([52,59],0).matches.length,0);
});
