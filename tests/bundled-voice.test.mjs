import {test} from 'node:test';
import assert from 'node:assert/strict';
const originalFetch=globalThis.fetch;
const originalWebkit=globalThis.webkit;
globalThis.webkit={messageHandlers:{instrument:{postMessage(){}}}};
globalThis.fetch=async()=>({ok:true,json:async()=>({entries:{c:'000.m4a','major third':'054.m4a'}})});
const {playBundledVoice,cancelBundledVoice,bundledPrompt}=await import('../static/js/core/bundled-voice.js');
globalThis.fetch=originalFetch;
globalThis.webkit=originalWebkit;
test('recorded speech sequences clips, applies balance, and cancels stale callbacks',async()=>{
 const original={fetch:globalThis.fetch,Audio:globalThis.Audio,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
 globalThis.fetch=async()=>({ok:true,blob:async()=>new Blob(['test'],{type:'audio/mp4'})});
 const timers=new Map(),players=[];let counter=0,completed=0;
 globalThis.setTimeout=fn=>{timers.set(++counter,fn);return counter;};globalThis.clearTimeout=id=>timers.delete(id);
 globalThis.Audio=class {constructor(url){this.url=url;players.push(this);} play(){return Promise.resolve();} pause(){this.paused=true;} removeAttribute(){} load(){}};
 const tick=()=>{const [id,fn]=timers.entries().next().value;timers.delete(id);return fn();};
 try {
  const clips=bundledPrompt('C\nmajor third');
  assert.equal(playBundledVoice(clips,{volume:.4,rate:1.2},()=>completed++),true);
  await tick();assert.equal(players[0].volume,.4);assert.equal(players[0].playbackRate,1.2);
  players[0].onended();await tick();assert.equal(completed,0);
  players[1].onended();assert.equal(completed,1);
  playBundledVoice(clips,{volume:1,rate:1},()=>completed++);await tick();
  const old=players.at(-1),staleEnd=old.onended;cancelBundledVoice();staleEnd();
  assert.equal(completed,1);assert.equal(old.paused,true);assert.equal(timers.size,0);
 } finally {cancelBundledVoice();Object.assign(globalThis,original);}
});
