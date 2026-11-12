import test from 'node:test';
import assert from 'node:assert/strict';
import { playedNotePositions, createPlayedNoteInput } from '../static/js/app/played-note-input.js';
import { validInstrumentEvent } from '../static/js/core/instrument-answer.js';

test('bass and guitar highlights match sounding octave at every available position',()=>{
    const pairs=positions=>positions.map(({string,fret})=>[string,fret]);
    assert.deepEqual(pairs(playedNotePositions(43,'bass')),[[4,15],[3,10],[2,5],[1,0]]);
    assert.deepEqual(pairs(playedNotePositions(55,'bass')),[[1,12]]);
    assert.deepEqual(pairs(playedNotePositions(64,'guitar')),[[4,14],[3,9],[2,5],[1,0]]);
    assert.deepEqual(playedNotePositions(23,'bass'),[]);
});

test('live layer refreshes without restarting its animation, clears on expiry and never displays in games',t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const calls=[],board={showPlayedPositions:(positions,label)=>calls.push({positions,label})};
    const state={mode:'scale',instrument:'bass',fretboard:board},input=createPlayedNoteInput(state);
    input.show({midi:43}); assert.equal(calls.at(-1).positions.length,4);
    const count=calls.length;t.mock.timers.tick(400);input.show({midi:43});assert.equal(calls.length,count);
    t.mock.timers.tick(400);assert.equal(calls.at(-1).positions.length,4);
    t.mock.timers.tick(251);assert.equal(calls.at(-1).positions.length,0);
    input.show({midi:43});state.mode='games';input.show({midi:43});assert.equal(calls.at(-1).positions.length,0);
    state.mode='chord';state.instrument='guitar';input.show({midi:64});assert.equal(calls.at(-1).label,'E4');
    const newer=[];state.fretboard={showPlayedPositions:p=>newer.push(p)};input.show({midi:64});assert.equal(calls.at(-1).positions.length,0);assert.equal(newer.at(-1).length,4);
    input.clear();assert.equal(newer.at(-1).length,0);
});

test('preview bridge validates octave and instrument before rendering',()=>{
    assert.equal(validInstrumentEvent({type:'preview',midi:43,instrument:'bass'}),true);
    assert.equal(validInstrumentEvent({type:'preview',midi:43.5,instrument:'bass'}),false);
    assert.equal(validInstrumentEvent({type:'preview',midi:43,instrument:'unknown'}),false);
    assert.equal(validInstrumentEvent({type:'preview-clear'}),true);
});
