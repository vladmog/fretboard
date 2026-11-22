import test from 'node:test';
import assert from 'node:assert/strict';
import * as Theory from '../static/js/core/music-theory.js';
import {isDropTwo} from '../static/js/core/drop-two.js';
import {getChordVoicings} from '../static/js/core/chord-voicings.js';
test('drop two lowers the second-highest tone, not the second-lowest',()=>{
 assert.ok(isDropTwo([55,60,64,71])); // C E G B -> G C E B
 assert.ok(isDropTwo([52,60,67])); // C E G -> E C G
 assert.equal(isDropTwo([60,64,67,71]),false);
 assert.equal(isDropTwo([52,60,67,71]),false); // drop three
 assert.equal(isDropTwo([48,60,64,67]),false); // doubled root
});
for(const instrument of ['guitar','bass'])test(`${instrument}: all requested seventh qualities and keys have genuine drop-two shapes`,()=>{
 const tuning=instrument==='bass'?Theory.BASS_TUNING:Theory.STANDARD_TUNING;
 const bases=instrument==='bass'?Theory.BASS_STRING_MIDI_BASES:undefined;
 for(const root of Theory.CHROMATIC_NOTES)for(const type of ['maj','min','maj7','min7','7','dim7','min7b5']){
  const chord=Theory.buildChord(root,type),shapes=getChordVoicings(chord,tuning,bases,{voicing:'drop2'});
  assert.ok(shapes.length,`${root} ${type}`);
  for(const shape of shapes){
   const actual=shape.positions.map(p=>p.midi).sort((a,b)=>a-b);
   // Independently generate each close inversion and lower its penultimate note.
   const pcs=chord.notes.map(n=>Theory.getNoteIndex(n)).sort((a,b)=>a-b);
   let match=false;
   for(let bass=12;bass<100;bass++)if(pcs.includes(bass%12)){
    const close=pcs.map(pc=>bass+(pc-bass%12+12)%12).sort((a,b)=>a-b);
    close[close.length-2]-=12;close.sort((a,b)=>a-b);
    if(JSON.stringify(close)===JSON.stringify(actual))match=true;
   }
   assert.ok(match);assert.equal(shape.inversion,chord.intervals.indexOf(shape.bass.label));
   assert.equal(new Set(shape.positions.map(p=>p.string)).size,chord.notes.length);
   assert.equal(Math.max(...shape.positions.map(p=>p.string))-Math.min(...shape.positions.map(p=>p.string)),chord.notes.length-1);
  }
 }
});

test('movement starts exactly one octave above the dropped bass at a visible position',async()=>{
 const {dropTwoMovement}=await import('../static/js/core/drop-two.js');
 for(const bases of [[40,45,50,55,59,64],Theory.BASS_STRING_MIDI_BASES]){
  const tuning=bases.length===4?Theory.BASS_TUNING:Theory.STANDARD_TUNING;
  for(const root of Theory.CHROMATIC_NOTES)for(const type of ['maj','min','maj7','min7','7','dim7','min7b5']){
   const shapes=getChordVoicings(Theory.buildChord(root,type),tuning,bases,{voicing:'drop2'});
   assert.ok(shapes.length);
   for(const shape of shapes){const m=dropTwoMovement(shape,bases);assert.ok(m);assert.equal(m.source.midi,m.destination.midi+12);assert.equal(bases[bases.length-m.source.string]+m.source.fret,m.source.midi);assert.ok(m.source.fret>=0&&m.source.fret<=15);assert.equal(m.destination.midi,Math.min(...shape.positions.map(p=>p.midi)));}
  }
 }
});
