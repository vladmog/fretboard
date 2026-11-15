import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spokenPrompt} from '../static/js/core/spoken-prompt.js';
test('dictation drops find and shortens natural minor without changing note names',()=>{
 assert.equal(spokenPrompt('C Natural Minor. Degree 5.'),'c minor. Degree 5.');
 assert.equal(spokenPrompt('Find the major third from F sharp'),'major third from f sharp');
 assert.equal(spokenPrompt('Center C. Find every E flat.'),'Center c. every e flat.');
 assert.equal(spokenPrompt('D is the minor third. Find the perfect fifth.'),'d is the minor third. perfect fifth.');
});

test('all shared speech paths receive lowercase isolated note letters',()=>{
 assert.equal(spokenPrompt('C'),'c');assert.equal(spokenPrompt('A C sharp E flat'),'a c sharp e flat');
 assert.equal(spokenPrompt('C is correct. Degree two.'),'c is correct. Degree two.');
});
