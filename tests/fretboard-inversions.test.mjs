import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inversionQuestions,inversionOptions,checkInversionStep,sanitizeInversionSettings} from '../static/js/core/fretboard-inversions.js';
import {sanitizeGauntletSequence} from '../static/js/games/gauntlet-library.js';
for(const instrument of ['guitar','bass'])test(`all inversion questions on ${instrument} have a legal anchored answer`,()=>{
 const questions=inversionQuestions(instrument,inversionOptions.chordTypes,[0,1,2,3]);assert.ok(questions.length>0);
 for(const q of questions){
  assert.ok(q.solution.every((p,i)=>i===0||p.string===q.solution[i-1].string||p.string===q.solution[i-1].string-1));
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

test('a chord tone on a skipped string is rejected without changing the answer',()=>{
 const q=inversionQuestions('guitar',['maj'],[0]).find(q=>q.solution[0].string>=4);
 const first=checkInversionStep(q,[],q.solution[0],'guitar');
 let found=false;
 for(let string=1;string<q.solution[0].string-1;string++)for(let fret=0;fret<=15;fret++){
  const result=checkInversionStep(q,first.selected,{string,fret},'guitar');
  if(result.message?.includes('do not skip')){assert.equal(result.correct,false);found=true;}
 }
 assert.ok(found);assert.equal(first.selected.length,1);
});

for(const instrument of ['guitar','bass'])test(`two-string triads and shells reuse Chords shapes on ${instrument}`,async()=>{
 const {getChordVoicings}=await import('../static/js/core/chord-voicings.js');
 const {instrumentConfig}=await import('../static/js/core/voice-leading.js');
 const {tuning,bases}=instrumentConfig(instrument);
 for(const [types,voicing] of [[['maj','min','dim'],'full'],[['maj7','min7','7'],'shell']]){
  const questions=inversionQuestions(instrument,types,[0,1,2,3],{stringCount:2,voicing});assert.ok(questions.length);
  for(const q of questions){
   const shapes=getChordVoicings(q.chord,tuning,bases,{voicing,stringCount:2});
   assert.equal(new Set(q.solution.map(p=>p.string)).size,2);
   assert.equal(q.solution.length,3);
   assert.ok(shapes.some(shape=>shape.positions.every(p=>q.solution.some(s=>s.string===p.string&&s.fret===p.fret))));
   let selected=[];
   for(const p of q.solution){const result=checkInversionStep(q,selected,p,instrument);assert.equal(result.correct,true,JSON.stringify(q));selected=result.selected;assert.equal(result.complete,selected.length===3);}
   assert.ok(inversionQuestions(instrument,types,[q.inversion],{stringCount:2,voicing,stringSet:q.stringSet}).every(item=>item.stringSet===q.stringSet));
  }
 }
});

test('saved pattern preferences are preserved and missing ones use Chords defaults',()=>{
 const defaults=sanitizeInversionSettings({});assert.equal(defaults.voicing,'full');assert.equal(defaults.stringCount,3);assert.equal(defaults.stringSet,'all');
 const saved=sanitizeInversionSettings({voicing:'shell',stringCount:2,stringSet:'4-3'});assert.equal(saved.voicing,'shell');assert.equal(saved.stringCount,2);assert.equal(saved.stringSet,'4-3');
});

for(const instrument of ['guitar','bass'])test(`full seventh patterns span three or four adjacent strings on ${instrument}`,()=>{
 for(const size of [3,4,'all']){
  const questions=inversionQuestions(instrument,['maj7','min7','7','min7b5','dim7'],[0,1,2,3],{stringCount:size});assert.ok(questions.length);
  const sizes=new Set();
  for(const q of questions){
   assert.equal(q.solution.length,4);assert.equal(new Set(q.solution.map(p=>p.label)).size,4);
   const strings=[...new Set(q.solution.map(p=>p.string))];sizes.add(strings.length);
   assert.ok(strings.every((n,i)=>i===0||n===strings[i-1]-1));
   assert.ok(Math.max(...q.solution.map(p=>p.fret))-Math.min(...q.solution.map(p=>p.fret))<=3);
   if(size!=='all')assert.equal(strings.length,size);
   let selected=[];for(const p of q.solution){const result=checkInversionStep(q,selected,p,instrument);assert.equal(result.correct,true);selected=result.selected;assert.equal(result.complete,selected.length===4);}
  }
  if(size==='all'){assert.ok(sizes.has(3));assert.ok(sizes.has(4));}
 }
});

test('hidden root accepts low and high G minor first inversions; shown root keeps the anchor',()=>{
 const hidden=inversionQuestions('bass',['min'],[1],{stringCount:3,showRootMarker:false});
 const q=hidden.find(q=>q.root==='G'&&q.solutions.some(s=>s.every(p=>p.fret<=3))&&q.solutions.some(s=>s.every(p=>p.fret>=12)));
 assert.ok(q,'G minor must offer both octave positions on the same strings');
 const low=q.solutions.find(s=>s.every(p=>p.fret<=3)),high=q.solutions.find(s=>s.every(p=>p.fret>=12));
 for(const solution of [low,high]){let selected=[];for(const p of solution){const result=checkInversionStep(q,selected,p,'bass');assert.equal(result.correct,true);selected=result.selected;assert.equal(result.complete,selected.length===3);}}
 const anchored=inversionQuestions('bass',['min'],[1],{stringCount:3,showRootMarker:true}).find(item=>item.root==='G'&&item.stringSet===q.stringSet&&item.anchor.fret>=12);
 assert.ok(anchored);assert.equal(checkInversionStep(anchored,[],low[0],'bass').correct,false);
 let selected=[];for(const p of anchored.solution){const result=checkInversionStep(anchored,selected,p,'bass');assert.equal(result.correct,true);selected=result.selected;}
 assert.equal(selected.length,3);
});
