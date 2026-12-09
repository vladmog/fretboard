import test from 'node:test';
import assert from 'node:assert/strict';
import {intervalCycle} from '../static/js/core/interval-counting.js';
test('interval cycles close once and have the mathematically expected lengths',()=>{
 const sizes=[0,12,6,4,3,12,2,12,3,4,6,12];
 for(let root=0;root<12;root++)for(let step=1;step<12;step++){
  const cycle=intervalCycle(root,step);
  assert.equal(cycle.length,sizes[step]);assert.equal(cycle.at(-1),root);
  assert.equal(new Set(cycle).size,cycle.length);
  cycle.forEach((note,i)=>assert.equal((note-(i?cycle[i-1]:root)+12)%12,step));
 }
 assert.deepEqual(intervalCycle(0,3),[3,6,9,0]);
});
