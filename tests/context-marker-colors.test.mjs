import test from 'node:test';
import assert from 'node:assert/strict';
import {contextMarkerColors} from '../static/js/core/context-marker-colors.js';
import {pitchColor,octaveRange} from '../static/js/core/octave-shading.js';
test('context fills match the shaded cell across instruments and root changes, with readable gray edges',()=>{
 for(const midiBases of [[28,33,38,43],[40,45,50,55,59,64]])for(let root=0;root<12;root++){
  for(let string=1;string<=midiBases.length;string++)for(let fret=1;fret<=15;fret++){
   const colors=contextMarkerColors(string,fret,{midiBases,root,octaveShading:true});
   const gray=pitchColor(midiBases[midiBases.length-string]+fret,root,...octaveRange(midiBases,15,root))[0];
   assert.equal(colors.color,`rgb(${gray},${gray},${gray})`);
   const border=Number(colors.borderColor.match(/\d+/)[0]);
   assert.ok(gray-border>=70);
   assert.ok(Number(colors.textColor.match(/\d+/)[0])<border);
  }
 }
 assert.equal(contextMarkerColors(1,5).color,'rgb(232,232,232)');
 assert.equal(contextMarkerColors(1,0).color,'none');
});
