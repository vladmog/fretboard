import {test} from 'node:test';
import assert from 'node:assert/strict';
import {degreePatternQuestions,sanitizeDegreeSettings,parseDegreePatterns} from '../static/js/core/degree-patterns.js';
import {sanitizeGauntletSequence} from '../static/js/games/gauntlet-library.js';
test('degree patterns count letters, not chord accidentals',()=>{
 const s=sanitizeDegreeSettings({mode:'patterns',patterns:['1-3-5','1-3-5-7','1-4-5']});
 const all=degreePatternQuestions(s);assert.equal(all.length,21);
 assert.deepEqual(all.find(q=>q.id==='D1-3-5').answers,['D','F','A']);
 assert.deepEqual(all.find(q=>q.id==='B1-3-5-7').answers,['B','D','F','A']);
 assert.deepEqual(all.find(q=>q.id==='F1-4-5').answers,['F','B','C']);
 assert.equal(degreePatternQuestions(sanitizeDegreeSettings({})).length,42);
});
test('custom patterns validate every degree and preserve ordering and repeated slots',()=>{
 assert.deepEqual(parseDegreePatterns('1 4 5\n1,3,5,7; 5-3-1'),[[1,4,5],[1,3,5,7],[5,3,1]]);
 for(const input of ['1','1 8','1 three 5','1 2 3 4 5 6 7 1','0 3 5'])assert.equal(parseDegreePatterns(input),null,input);
 const pool=degreePatternQuestions(sanitizeDegreeSettings({mode:'patterns',patterns:[],customPatterns:[[1,3,1]]}));
 assert.deepEqual(pool.find(q=>q.root==='C').answers,['C','E','C']);
 assert.equal(degreePatternQuestions(sanitizeDegreeSettings({mode:'patterns',patterns:[],customPatterns:[]})).length,0);
});
test('legacy Degree Counting gauntlets keep single degree even with pattern defaults',()=>{
 const rows=sanitizeGauntletSequence([{game:'scale-degree-counting',seconds:120},{game:'scale-degree-counting',settings:{showLabels:false}},{game:'scale-degree-counting',settings:{mode:'patterns',patterns:['1-4-5']}}],['scale-degree-counting'],{},{mode:'patterns',showColors:true});
 assert.equal(rows[0].settings.mode,'single');assert.equal(rows[0].seconds,120);assert.equal(rows[0].settings.showColors,true);
 assert.equal(rows[1].settings.mode,'single');assert.equal(rows[1].settings.showLabels,false);assert.equal(rows[2].settings.mode,'patterns');
});
