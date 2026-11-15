import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {compilePrompt} from '../static/js/core/prompt-clips.js';
const {entries}=JSON.parse(fs.readFileSync(new URL('../static/data/voice-faye.json',import.meta.url)));
test('bundled prompts preserve musical names and prefer complete phrases',()=>{
 const clips=compilePrompt('C sharp\nMinor seventh',entries);
 assert.deepEqual(clips.map(c=>c.file),[entries['c sharp'],entries['minor seventh']]);
 assert.equal(clips[1].pauseMs,100);
 assert.ok(compilePrompt('b flat is the major third. Find the perfect fifth',entries));
 assert.ok(compilePrompt('C Harmonic Minor. Degree 7',entries));
 assert.ok(compilePrompt('major fourteenth from E flat',entries));
 assert.ok(compilePrompt('Center C. Find the note 2 rows up, 1 columns left.',entries));
});
test('unknown text falls back as a whole instead of silently dropping words',()=>{
 assert.equal(compilePrompt('C sharp secret nonsense',entries),null);
 assert.equal(compilePrompt('',entries),null);
 assert.equal(compilePrompt('C sharpish',entries),null);
});
test('all ordinary and compound interval prompts resolve for every named root',()=>{
 const intervals=['unison','minor second','major second','minor third','major third','perfect fourth','tritone','perfect fifth','minor sixth','major sixth','minor seventh','major seventh','octave','minor ninth','major ninth','minor tenth','major tenth','perfect eleventh','augmented eleventh','perfect twelfth','minor thirteenth','major thirteenth','minor fourteenth','major fourteenth','double octave'];
 for(const root of ['c','d','e','f','g','a','b'])for(const accidental of ['',' sharp',' flat'])for(const interval of intervals){
  assert.ok(compilePrompt(`${interval} from ${root}${accidental}`,entries),interval);
  assert.ok(compilePrompt(`${root}${accidental} is the ${interval}. Find the minor third.`,entries));
 }
});

test('degree counting separates root from degrees without slowing the sequence',()=>{
 const clips=compilePrompt('c\n\none, three, five',entries);
 assert.deepEqual(clips.map(c=>c.pauseMs),[0,450,50,50]);
 assert.equal(compilePrompt('c\n\nthree',entries)[1].pauseMs,450);
});
