import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inversionQuestions,inversionOptions,checkInversionStep,sanitizeInversionSettings} from '../static/js/core/fretboard-inversions.js';
import {sanitizeGauntletSequence} from '../static/js/games/gauntlet-library.js';
for(const instrument of ['guitar','bass'])test(`all inversion questions on ${instrument} have a legal anchored answer`,()=>{
 const questions=inversionQuestions(instrument,inversionOptions.chordTypes,[0,1,2,3]);assert.ok(questions.length>0);
 for(const type of inversionOptions.chordTypes){
  for(const inversion of (['maj','min','dim','aug'].includes(type)?[0,1,2]:[0,1,2,3]))assert.ok(questions.some(q=>q.type===type&&q.inversion===inversion),`${instrument} ${type} inversion ${inversion}`);
 }
 for(const inversion of [0,1,2,3])assert.ok(questions.some(q=>q.inversion===inversion));
 for(const q of questions){
  let selected=[];
  for(const position of q.solution){const result=checkInversionStep(q,selected,position,instrument);assert.equal(result.correct,true,JSON.stringify(q));selected=result.selected;assert.equal(result.complete,selected.length===q.chord.notes.length);}
  assert.ok(selected.some(p=>p.string===q.anchor.string&&p.fret===q.anchor.fret));
 }
});
test('inversion answers enforce string order, bass tone, and the marked root',()=>{
 const q=inversionQuestions('guitar',['maj'],[1])[0];
 assert.equal(checkInversionStep(q,[],q.anchor,'guitar').correct,false);
 const first=checkInversionStep(q,[],q.solution[0],'guitar');assert.equal(first.correct,true);
 assert.equal(checkInversionStep(q,first.selected,q.solution[0],'guitar').correct,false);
 const shiftedRoot={...q.anchor,fret:q.anchor.fret+12};
 assert.equal(checkInversionStep(q,first.selected,shiftedRoot,'guitar').correct,false);
});
test('legacy gauntlets stay in note finding even when normal drills use inversions',()=>{
 const rows=sanitizeGauntletSequence([{game:'fretboard-drills',seconds:300},{game:'fretboard-drills',seconds:60,settings:{showLabels:false}},{game:'fretboard-drills',seconds:90,settings:{mode:'chord-inversions',chordTypes:['min7'],inversions:[2]}}],['fretboard-drills'],{mode:'chord-inversions',showLabels:false,limitDistance:true,distance:3});
 assert.equal(rows[0].settings.mode,'note-finding');assert.equal(rows[0].settings.distance,3);assert.equal(rows[0].seconds,300);
 assert.equal(rows[1].settings.mode,'note-finding');assert.equal(rows[1].settings.showLabels,false);
 assert.equal(rows[2].settings.mode,'chord-inversions');assert.deepEqual(rows[2].settings.inversions,[2]);
 assert.equal(sanitizeInversionSettings({}).mode,'note-finding');
});
