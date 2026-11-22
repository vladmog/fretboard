import test from 'node:test';
import assert from 'node:assert/strict';
import {pitchGray,interpolatedOpenPitch} from '../static/js/core/octave-shading.js';
test('pitch shading interpolates between strings and keeps identical pitches the same shade',()=>{
 const guitar=[40,45,50,55,59,64],bass=[28,33,38,43];
 assert.equal(interpolatedOpenPitch(guitar,1.5),47.5);
 assert.equal(interpolatedOpenPitch(guitar,3.5),57);
 assert.equal(interpolatedOpenPitch(guitar,0)+12,interpolatedOpenPitch(bass,2)+14);
 assert.equal(pitchGray(52),pitchGray(interpolatedOpenPitch(guitar,2)+2));
 assert.ok(pitchGray(60)-pitchGray(48)>=40);
 assert.ok(Math.abs(interpolatedOpenPitch(guitar,.999)-interpolatedOpenPitch(guitar,1.001))<.02);
 assert.equal(interpolatedOpenPitch(guitar,-1),40);
 assert.equal(interpolatedOpenPitch(guitar,9),64);
});
