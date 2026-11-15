import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSpokenSequence,resolveSpokenSequence} from '../static/js/core/spoken-answer.js';
import {gradeSpokenSequence} from '../static/js/games/spoken-sequence.js';
const state={activeMode:'chord-builder',currentRoot:'A',currentChordType:'maj',chordNotes:[9,1,4],currentDegreeIndex:0};
test('spoken phrases preserve ordered codewords, accidentals, repeats and double accidentals',()=>{
 assert.deepEqual(parseSpokenSequence('Alpha Charlie sharp Echo'),[{note:9,spelling:'A'},{note:1,spelling:'C#'},{note:4,spelling:'E'}]);
 assert.deepEqual(parseSpokenSequence('A, C sharp, and E'),parseSpokenSequence('Alpha Charlie sharp Echo'));
 assert.deepEqual(parseSpokenSequence('Bravo double flat alpha alpha'),[{note:9,spelling:'Bbb'},{note:9,spelling:'A'},{note:9,spelling:'A'}]);
 for(const text of ['repeat','next','C or D','alpha sharp nonsense echo','alpha double echo','alpha and'])assert.equal(parseSpokenSequence(text),null,text);
 assert.deepEqual(resolveSpokenSequence([{transcript:'alpha charlie sharp echo'},{transcript:'alpha delta flat echo'}]),parseSpokenSequence('alpha charlie sharp echo'));
});
test('batch grading keeps later positions aligned after errors, checks spelling only when strict, and rejects extra notes',()=>{
 const notes=parseSpokenSequence('alpha delta flat foxtrot');
 assert.deepEqual(gradeSpokenSequence(state,notes,true),['correct','spelling','wrong']);
 assert.deepEqual(gradeSpokenSequence(state,notes,false),['correct','correct','wrong']);
 assert.deepEqual(gradeSpokenSequence(state,parseSpokenSequence('bravo charlie sharp echo'),true),['wrong','correct','correct']);
 assert.deepEqual(gradeSpokenSequence(state,parseSpokenSequence('alpha charlie sharp echo golf')),['correct','correct','correct','wrong']);
 assert.deepEqual(gradeSpokenSequence({...state,currentDegreeIndex:1},parseSpokenSequence('charlie sharp echo'),true),['correct','correct']);
 assert.equal(state.currentDegreeIndex,0);
});

test('full scales and extended chords retain every slot and spelling',()=>{
 const notes=parseSpokenSequence('foxtrot sharp golf sharp alpha bravo charlie sharp delta echo');
 const scale={activeMode:'scale-builder',currentRoot:'F#',currentScaleType:'natural_minor',scaleNotes:[6,8,9,11,1,2,4],currentDegreeIndex:0};
 assert.deepEqual(gradeSpokenSequence(scale,notes,true),Array(7).fill('correct'));
 const extended={activeMode:'chord-builder',currentRoot:'C',currentDegreeIndex:0,chordNotes:[0,4,7,11,2,5,9],scaleChordQuestion:{notes:['C','E','G','B','D','F','A']}};
 assert.deepEqual(gradeSpokenSequence(extended,parseSpokenSequence('charlie echo golf bravo delta foxtrot alpha'),true),Array(7).fill('correct'));
});

test('hidden alternatives cannot veto or replace the displayed diminished-chord answer',()=>{
 const spoken=resolveSpokenSequence([{transcript:'Alpha Charlie Echo Flat'},{transcript:'Alpha Charlie Echo'},{transcript:'Alpha Charlie Delta sharp'}]);
 assert.deepEqual(spoken,[{note:9,spelling:'A'},{note:0,spelling:'C'},{note:3,spelling:'Eb'}]);
 assert.deepEqual(gradeSpokenSequence({activeMode:'chord-builder',currentRoot:'A',currentChordType:'dim',chordNotes:[9,0,3],currentDegreeIndex:0},spoken,true),['correct','correct','correct']);
 assert.equal(resolveSpokenSequence([{transcript:'unclear words'},{transcript:'Alpha Charlie Echo flat'}]),null);
});


test('compact recognition transcripts expand into ordered notes only in sequence parsing',()=>{
 for(const [text,expected] of [
  ['ACE',['A','C','E']],['FAC',['F','A','C']],['ace',['A','C','E']],['fac',['F','A','C']],
  ['ACE flat',['A','C','Eb']],['AC sharp E',['A','C#','E']],['A CE',['A','C','E']],
  ['BB D',['B','B','D']],['Bb D',['Bb','D']],['Bbb D',['Bbb','D']],
  ['bee dee eff',['B','D','F']],['Apple Charlie Echo',['A','C','E']],
  ['Americana Charlie Echo',['A','C','E']],['ACE no FAC',['F','A','C']]
 ])assert.deepEqual(parseSpokenSequence(text)?.map(n=>n.spelling),expected,text);
 for(const text of ['Alpha','Apple','Americana','bee','Bb','Bbb','repeat','A'.repeat(16)])assert.equal(parseSpokenSequence(text),null,text);
 assert.deepEqual(resolveSpokenSequence([{transcript:'ACE'},{transcript:'FAC'}]).map(n=>n.spelling),['A','C','E']);
});
