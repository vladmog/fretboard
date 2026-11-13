import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spokenPrompt} from '../static/js/core/spoken-prompt.js';
test('dictation drops find and shortens natural minor without changing note names',()=>{
 assert.equal(spokenPrompt('C Natural Minor. Degree 5.'),'C minor. Degree 5.');
 assert.equal(spokenPrompt('Find the major third from F sharp'),'major third from F sharp');
 assert.equal(spokenPrompt('Center C. Find every E flat.'),'Center C. every E flat.');
 assert.equal(spokenPrompt('D is the minor third. Find the perfect fifth.'),'D is the minor third. perfect fifth.');
});
