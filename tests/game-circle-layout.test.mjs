import test from 'node:test';
import assert from 'node:assert/strict';
import {circleSlot,registerCircleLayout} from '../static/js/games/circle-layout.js';
test('fifths order is a permutation preserving C at top and note identities',()=>{
 const order=Array.from({length:12},(_,pitch)=>pitch).sort((a,b)=>circleSlot(a,{circleLayout:'fifths'})-circleSlot(b,{circleLayout:'fifths'}));
 assert.deepEqual(order,[0,7,2,9,4,11,6,1,8,3,10,5]);
 for(let pitch=0;pitch<12;pitch++)assert.equal(circleSlot(pitch,{}),pitch);
});
test('SVG reorder keeps text upright and leaves pitch identities intact',()=>{
 const node=attrs=>({attrs,dataset:{},setAttribute(k,v){this.attrs[k]=String(v);},getAttribute(k){return this.attrs[k];}});
 const svg=node({});const groups=Array.from({length:12},(_,pitch)=>{
  const text=node({x:100,y:25});const g=node({'data-note-index':String(pitch)});g.querySelectorAll=()=>[text];g.text=text;return g;
 });
 registerCircleLayout(svg,groups,100,{circleLayout:'fifths'});
 assert.equal(groups[7].attrs['data-note-index'],'7');
 assert.equal(groups[7].attrs.transform,'rotate(-180 100 100)');
 assert.equal(groups[7].text.attrs.transform,'rotate(180 100 25)');
 registerCircleLayout(svg,groups,100,{});assert.equal(groups[7].attrs.transform,'rotate(0 100 100)');
});
