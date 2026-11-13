import test from 'node:test';
import assert from 'node:assert/strict';
import {TRIAD_SCALES,scaleChordQuestions,scaleChordDegree} from '../static/js/core/scale-chord-questions.js';
import {buildScale,buildChord} from '../static/js/core/music-theory.js';
test('all seven degrees in every supported scale and mode have correctly spelled triads',()=>{
 const roots=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
 const questions=scaleChordQuestions(roots,TRIAD_SCALES);
 assert.equal(questions.length,roots.length*TRIAD_SCALES.length*7);
 for(const q of questions){
  const scale=buildScale(q.scaleRoot,q.scaleType);
  assert.deepEqual(q.notes,[0,2,4].map(n=>scale.notes[(q.degree-1+n)%7]));
  assert.deepEqual(buildChord(q.root,q.chordType).notes,q.notes);
 }
 assert.deepEqual(scaleChordQuestions(['C'],['major'])[1].notes,['D','F','A']);
 assert.deepEqual(scaleChordQuestions(['C'],['dorian'])[3].notes,['F','A','C']);
 assert.deepEqual(scaleChordQuestions(['C'],['pentatonic_major']),[]);
});
test('numbers hide quality and Roman numerals show major minor diminished augmented',()=>{
 for(const [chordType,expected] of [['maj','III'],['min','iii'],['dim','iii°'],['aug','III+']]){
  assert.equal(scaleChordDegree({degree:3,chordType},false),'3');
  assert.equal(scaleChordDegree({degree:3,chordType},true),expected);
 }
});
test('extensions stack scale thirds on every degree without omitting altered tones',()=>{
 const sizes=[3,4,5,6,7];
 for(const q of scaleChordQuestions(['C','F#','Bb'],TRIAD_SCALES,sizes)){
  const scale=buildScale(q.scaleRoot,q.scaleType);
  assert.equal(q.notes.length,q.chordSize);
  assert.deepEqual(q.notes,Array.from({length:q.chordSize},(_,i)=>scale.notes[(q.degree-1+i*2)%7]));
  assert.equal(new Set(q.notes).size,q.chordSize);
 }
 const chords=scaleChordQuestions(['C'],['major'],[7]);
 assert.deepEqual(chords[0].notes,['C','E','G','B','D','F','A']);
 assert.deepEqual(chords[3].intervals,['1','3','5','7','9','#11','13']);
 assert.deepEqual(chords[6].intervals,['1','b3','b5','b7','b9','11','b13']);
 assert.equal(scaleChordDegree(chords[6],true),'viiø13(b9,b13)');
 assert.equal(scaleChordQuestions(['C'],['major'],[]).length,0);
 assert.equal(scaleChordQuestions(['C'],['major'],[4,4,7,99]).length,14);
});
test('extended chord feedback has accurate quality and ascending compound pitches',async()=>{
 const {scaleChordName,scaleChordMIDIs}=await import('../static/js/core/scale-chord-questions.js');
 const seventh=scaleChordQuestions(['C'],['major'],[4]);
 assert.equal(scaleChordName(seventh[0]),'Major 7th');
 assert.equal(scaleChordName(seventh[4]),'Dominant 7th');
 const q=scaleChordQuestions(['C'],['major'],[7])[0];
 assert.deepEqual(scaleChordMIDIs(q),[36,40,43,47,50,53,57]);
 assert.ok(scaleChordName(q).includes('13'));
});
