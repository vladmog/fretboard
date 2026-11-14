import test from 'node:test';
import assert from 'node:assert/strict';
import { needsSpellingRetry } from '../static/js/games/note-spelling.js';

test('enharmonic chord answer retries only its spelling', () => {
 const state={activeMode:'chord-builder',currentRoot:'C',currentChordType:'min',currentDegreeIndex:1};
 assert.equal(needsSpellingRetry(state,3,'D#'),true);
 assert.equal(needsSpellingRetry(state,3,'Eb'),false);
 assert.equal(needsSpellingRetry(state,4,'E'),false); // normal wrong-note path
 assert.equal(needsSpellingRetry(state,3),false); // taps and voice remain pitch based
 assert.equal(state.currentDegreeIndex,1);
});
test('scale spelling follows the key, including enharmonic naturals', () => {
 const state={activeMode:'scale-builder',currentRoot:'F#',currentScaleType:'major',currentDegreeIndex:6};
 assert.equal(needsSpellingRetry(state,5,'F'),true);
 assert.equal(needsSpellingRetry(state,5,'E#'),false);
 const flat={...state,currentRoot:'F',currentDegreeIndex:3};
 assert.equal(needsSpellingRetry(flat,10,'A#'),true);
 assert.equal(needsSpellingRetry(flat,10,'Bb'),false);
});

test('interval prompts spell the requested degree and roots, including compound intervals',()=>{
 const base={activeMode:'root-to-interval',currentRoot:'C',currentSemitone:3};
 assert.equal(needsSpellingRetry(base,3,'D#'),true);
 assert.equal(needsSpellingRetry(base,3,'Eb'),false);
 assert.equal(needsSpellingRetry({...base,currentRoot:'D#',currentSemitone:4},7,'G'),true);
 assert.equal(needsSpellingRetry({...base,currentRoot:'D#',currentSemitone:4},7,'F##'),false);
 assert.equal(needsSpellingRetry({...base,currentSemitone:6},6,'F#'),false);
 assert.equal(needsSpellingRetry({...base,currentSemitone:6},6,'Gb'),false);
 assert.equal(needsSpellingRetry({...base,activeMode:'interval-to-interval',targetSemitone:18},6,'Gb'),true);
 assert.equal(needsSpellingRetry({...base,activeMode:'interval-to-root',currentRoot:'F#'},6,'Gb'),true);
 assert.equal(needsSpellingRetry({...base,activeMode:'interval-to-root',currentRoot:'F#'},6,'F#'),false);
});
