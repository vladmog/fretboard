import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const catalog=JSON.parse(fs.readFileSync(new URL('../static/data/voice-faye.json',import.meta.url)));
test('every bundled phrase has a nonempty AAC asset packaged under static',()=>{
 const files=Object.values(catalog.entries);
 assert.equal(files.length,105);assert.equal(new Set(files).size,files.length);
 for(const file of files){
  assert.match(file,/^\d{3}\.m4a$/);
  const bytes=fs.readFileSync(new URL('../static/audio/faye/'+file,import.meta.url));
  assert.ok(bytes.length>1000,file);assert.equal(bytes.subarray(4,8).toString(),'ftyp',file);
 }
});
