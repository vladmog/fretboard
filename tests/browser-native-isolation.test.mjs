import {test} from 'node:test';
import assert from 'node:assert/strict';

test('browser speech never requests the native voice catalog or recordings',async()=>{
 const original=globalThis.fetch;
 const requests=[];
 globalThis.fetch=async url=>{requests.push(String(url));throw Error('Unexpected native asset request');};
 try{
  const voice=await import('../static/js/core/bundled-voice.js?browser-isolation');
  assert.equal(voice.hasBundledVoice(),false);
  assert.equal(voice.bundledPrompt('C major'),null);
  assert.equal(voice.playBundledVoice(voice.bundledPrompt('C major'),{volume:1,rate:1},()=>{}),false);
  assert.deepEqual(requests,[]);
 }finally{globalThis.fetch=original;}
});
