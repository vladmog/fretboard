import test from 'node:test';
import assert from 'node:assert/strict';
import {pitchColor,fretAtPosition,octaveRange} from '../static/js/core/octave-shading.js';
test('octave steps follow whole fret cells and actual string pitches',()=>{
 const positions=Array.from({length:16},(_,i)=>i*20);
 assert.equal(fretAtPosition(1,positions,15),1);
 assert.equal(fretAtPosition(20,positions,15),1);
 assert.equal(fretAtPosition(21,positions,15),2);
 assert.equal(fretAtPosition(299,positions,15),15);
 // A string: B at fret 2, C at fret 3. Entire cells share one shade.
 assert.deepEqual(pitchColor(45+fretAtPosition(21,positions,15)),pitchColor(47));
 assert.deepEqual(pitchColor(45+fretAtPosition(39,positions,15)),pitchColor(47));
 assert.deepEqual(pitchColor(45+fretAtPosition(41,positions,15)),pitchColor(48));
 assert.notDeepEqual(pitchColor(48),pitchColor(47));
});

test('each C-through-B octave has one shade, with a clear step at C',()=>{
 for(let octave=2;octave<=5;octave++){
  const c=(octave+1)*12;
  for(let semitone=0;semitone<12;semitone++)assert.deepEqual(pitchColor(c+semitone),pitchColor(c));
  if(octave>2)assert.notDeepEqual(pitchColor(c),pitchColor(c-1));
 }
});

test('root-relative bands change at each selected root',()=>{
 for(let root=0;root<12;root++){
  const start=48+root;
  for(let offset=0;offset<12;offset++)assert.deepEqual(pitchColor(start+offset,root),pitchColor(start,root));
  assert.notDeepEqual(pitchColor(start,root),pitchColor(start-1,root));
 }
 assert.deepEqual(pitchColor(60,2),pitchColor(61,2));
 assert.notDeepEqual(pitchColor(62,2),pitchColor(61,2));
});

test('neutral stepped palette matches the approved visible guitar preview',()=>{
 const shades=[157,182,206,231];
 shades.forEach((gray,i)=>assert.deepEqual(pitchColor((i+3)*12),[gray,gray,gray]));
});
test('bass and guitar use the same approved visible endpoints for every root',()=>{
 for(const bases of [[28,33,38,43],[40,45,50,55,59,64]])for(let root=0;root<12;root++){
  const range=octaveRange(bases,15,root);
  assert.deepEqual(pitchColor(Math.min(...bases)+1,root,...range),[157,157,157]);
  assert.deepEqual(pitchColor(Math.max(...bases)+15,root,...range),[231,231,231]);
  for(let octave=range[0];octave<range[1];octave++){
   assert.ok(pitchColor((octave+1)*12+root,root,...range)[0]>pitchColor(octave*12+root,root,...range)[0]);
  }
 }
});
