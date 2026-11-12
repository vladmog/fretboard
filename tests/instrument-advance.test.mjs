import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createInstrumentAdvanceGate} from '../static/js/games/instrument-advance.js';

test('a fresh pluck advances a solved round without answering the next with its fused position',()=>{
    const route=createInstrumentAdvanceGate();
    let ready=false, advances=0;
    const advance=()=>{if(!ready)return false;ready=false;advances++;return true;};
    assert.equal(route({type:'note'},advance),null);
    ready=true; // That note's answer completed the question.
    assert.equal(route({type:'position'},advance),null);
    assert.equal(advances,0); // A sustain or delayed vision update cannot advance.
    assert.equal(route({type:'note'},advance),'advanced');
    assert.equal(advances,1);
    assert.equal(route({type:'position'},advance),'ignored-position');
    assert.equal(route({type:'position'},advance),'ignored-position');
    assert.equal(advances,1);
    assert.equal(route({type:'note'},advance),null);
    assert.equal(route({type:'position'},advance),null); // Fresh answer pluck.
});

test('manual Next also consumes the pending position and cannot skip an unanswered round',()=>{
    const route=createInstrumentAdvanceGate();
    assert.equal(route({type:'next'},()=>false),'not-ready');
    assert.equal(route({type:'next'},()=>true),'advanced');
    assert.equal(route({type:'position'},()=>{throw Error('must not advance');}),'ignored-position');
    assert.equal(route({type:'note'},()=>false),null);
    assert.equal(route({type:'position'},()=>false),null);
});

test('bass G-string fret 19 repeats before advance and consumes the whole pluck',()=>{
 const route=createInstrumentAdvanceGate();let repeats=0,advances=0;
 const advance=()=>{advances++;return true;};
 assert.equal(route({type:'note',instrument:'bass',midi:62},advance,()=>{repeats++;return true;}),'repeated');
 assert.equal(repeats,1);assert.equal(advances,0);
 assert.equal(route({type:'position'},advance),'ignored-position');
 assert.equal(route({type:'note',instrument:'bass',midi:50},()=>false),null);
 assert.equal(route({type:'position'},advance),null);
 assert.equal(route({type:'note',instrument:'guitar',midi:62},()=>false),null);
 assert.equal(route({type:'note',instrument:'bass',midi:62},advance),'repeat-unavailable');
 assert.equal(advances,0);
});
