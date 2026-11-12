import {test} from 'node:test';
import assert from 'node:assert/strict';
import {identifyArpeggio,validInstrumentEvent} from '../static/js/core/instrument-answer.js';

test('root-first arpeggios classify performed notes without consulting the answer',()=>{
    assert.deepEqual(identifyArpeggio([36,40,43,48],['maj','min']),['maj']);
    assert.deepEqual(identifyArpeggio([38,41,45],['maj','min']),['min']);
    assert.deepEqual(identifyArpeggio([36,40],['maj','min']),[]);
    assert.deepEqual(identifyArpeggio([36,40,43,46],['maj','min']),[]);
    assert.deepEqual(identifyArpeggio([],['maj']),[]);
});
test('bridge rejects invalid notes, mismatched octaves and forged positions',()=>{
    assert.equal(validInstrumentEvent({type:'note',midi:28,instrument:'bass'}),true);
    assert.equal(validInstrumentEvent({type:'note',midi:28.2,instrument:'bass'}),false);
    assert.equal(validInstrumentEvent({type:'position',midi:43,string:2,fret:5,instrument:'bass'}),true);
    assert.equal(validInstrumentEvent({type:'position',midi:55,string:2,fret:5,instrument:'bass'}),false);
    assert.equal(validInstrumentEvent({type:'position',midi:28,string:8,fret:0,instrument:'bass'}),false);
    assert.equal(validInstrumentEvent({type:'configure'}),false);
    assert.equal(validInstrumentEvent({type:'commit'}),true);
});
