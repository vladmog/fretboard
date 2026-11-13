import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
globalThis.localStorage={getItem:()=>null,setItem(){}};
const originalFetch=globalThis.fetch;
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(url,'utf8'))});
const {createIntervalPrompts}=await import('../static/js/games/interval-prompts.js');
globalThis.fetch=originalFetch;

test('spoken interval order follows the live preference and defaults to interval first', () => {
    const state = { activeMode:'root-to-interval', currentRoot:'F#', currentSemitone:2 };
    const names = {2:'Major 2nd',3:'Minor 3rd'};
    let rootFirst=false;
    const {questionSpeech}=createIntervalPrompts(state,names,3,()=>3,()=>rootFirst);
    assert.equal(questionSpeech(),'major second from f sharp');
    rootFirst=true;
    assert.equal(questionSpeech(),'f sharp\nmajor second');
    state.currentRoot='D';state.currentSemitone=3;
    assert.equal(questionSpeech(),'d\nminor third');
    rootFirst=false;
    assert.equal(questionSpeech(),'minor third from d');
    assert.equal(createIntervalPrompts(state,names,3,()=>3).questionSpeech(),'minor third from d');
});


test('a standalone spoken root uses lowercase to avoid capital-letter announcements', () => {
    const state={activeMode:'root-to-interval',currentRoot:'C',currentSemitone:2};
    const {questionSpeech}=createIntervalPrompts(state,{2:'Major 2nd'},3,()=>3,()=>true);
    assert.equal(questionSpeech(),'c\nmajor second');
});

test('scale chord size is announced without changing interval training prompts',()=>{
 const state={scaleChordQuestion:{scaleRoot:'C',scaleType:'major',degree:5,chordSize:7}};
 const {questionSpeech}=createIntervalPrompts(state,{},3,()=>3);
 assert.equal(questionSpeech(),'c Major. Degree 5. thirteenth chord');
});
