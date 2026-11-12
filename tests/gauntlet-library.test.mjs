import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sanitizeGauntletSequence,saveGauntletRoutine,loadGauntletRoutine} from '../static/js/games/gauntlet-library.js';
test('legacy steps retain durations and configuration; new steps default to one minute',()=>{
    const rows=sanitizeGauntletSequence([{game:'a',seconds:300,settings:{mode:'reverse'}},{game:'a'}],['a']);
    assert.equal(rows[0].seconds,300);assert.equal(rows[0].settings.mode,'reverse');assert.equal(rows[1].seconds,60);
});
test('named routines round-trip independent step names, order, durations and settings',()=>{
    const settings={name:'Morning',routineId:'',routines:[],sequence:[{game:'a',name:'Reverse',seconds:60,settings:{roots:['C']}}]};
    saveGauntletRoutine(settings,false,()=> 'one');
    settings.name='Evening';settings.sequence[0].name='Forward';settings.sequence[0].settings.roots.push('D');
    saveGauntletRoutine(settings,true,()=> 'two');
    assert.equal(settings.routines.length,2);
    loadGauntletRoutine(settings,'one');assert.equal(settings.name,'Morning');assert.equal(settings.sequence[0].name,'Reverse');
    assert.deepEqual(settings.sequence[0].settings.roots,['C']);
    settings.sequence[0].settings.roots.push('E');assert.deepEqual(settings.routines[0].sequence[0].settings.roots,['C']);
    settings.name='Morning revised';saveGauntletRoutine(settings);assert.equal(settings.routines.length,2);assert.equal(settings.routines[0].name,'Morning revised');
    assert.equal(loadGauntletRoutine(settings,'missing'),false);
});
