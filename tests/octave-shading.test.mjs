import test from 'node:test';
import assert from 'node:assert/strict';
import {pitchGray,fretAtPosition} from '../static/js/core/octave-shading.js';
test('octave steps follow whole fret cells and actual string pitches',()=>{
 const positions=Array.from({length:16},(_,i)=>i*20);
 assert.equal(fretAtPosition(1,positions,15),1);
 assert.equal(fretAtPosition(20,positions,15),1);
 assert.equal(fretAtPosition(21,positions,15),2);
 assert.equal(fretAtPosition(299,positions,15),15);
 // A string: B at fret 2, C at fret 3. Entire cells share one shade.
 assert.equal(pitchGray(45+fretAtPosition(21,positions,15)),pitchGray(47));
 assert.equal(pitchGray(45+fretAtPosition(39,positions,15)),pitchGray(47));
 assert.equal(pitchGray(45+fretAtPosition(41,positions,15)),pitchGray(48));
 assert.equal(pitchGray(48)-pitchGray(47),40);
});

test('each C-through-B octave has one shade, with a clear step at C',()=>{
 for(let octave=1;octave<=5;octave++){
  const c=(octave+1)*12;
  for(let semitone=0;semitone<12;semitone++)assert.equal(pitchGray(c+semitone),pitchGray(c));
  if(octave>1)assert.equal(pitchGray(c)-pitchGray(c-1),40);
 }
});
