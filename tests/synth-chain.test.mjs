import test from 'node:test';
import assert from 'node:assert/strict';
import {createSynthChain} from '../static/js/core/synth-chain.js';
import {encodeChordWav,renderChord} from '../static/js/core/rendered-chord.js';
import {chordTone} from './helpers/chord-tone.mjs';
import {getDefaults} from '../static/js/core/sound.js';
test('shared live/offline chain wires every timbre setting, effects and gain',()=>{
 const Tone=chordTone(),context=new Tone.OfflineContext(2,1,48000);
 const p={...getDefaults(),oscillatorType:'triangle',attack:.07,decay:.4,sustain:.3,release:1.1,filterType:'highpass',filterFrequency:1300,filterQ:2,reverbDecay:1.7,reverbWet:.6,limiterThreshold:-4,volume:-12};
 const chain=createSynthChain(Tone,context,p,2);
 assert.deepEqual(chain.synth.options.options,{oscillator:{type:'triangle'},envelope:{attack:.07,decay:.4,sustain:.3,release:1.1}});
 assert.deepEqual(chain.filter.options,{context,type:'highpass',frequency:1300,Q:2});
 assert.deepEqual(chain.reverb.options,{context,decay:1.7,wet:.6});
 assert.deepEqual(chain.limiter.options,{context,threshold:-4});
 assert.equal(chain.synth.connected,chain.filter);assert.equal(chain.filter.connected,chain.reverb);assert.equal(chain.reverb.connected,chain.limiter);
 assert.equal(chain.synth.volume.value,-12+20*Math.log10(2));
});
test('render cache invalidates for timbre, strum, notes, and note level',async()=>{
 const Tone=chordTone(),p=getDefaults(),notes=['D3','F3','A3'];
 const first=await renderChord(Tone,notes,p,1);
 assert.equal(await renderChord(Tone,notes,p,1),first);assert.equal(Tone.graphs.length,1);
 for(const change of [{oscillatorType:'square'},{attack:.05},{decay:.2},{sustain:.1},{release:.2},{filterFrequency:800},{filterQ:2},{reverbDecay:1},{reverbWet:.2},{volume:-15},{strumDelay:.2},{noteDuration:.4}])await renderChord(Tone,notes,{...p,...change},1);
 await renderChord(Tone,['C3','E3','G3'],p,1);await renderChord(Tone,notes,p,2);
 assert.equal(Tone.graphs.length,15);
});
test('native transport encodes stereo PCM without applying a second synth or volume',()=>{
 const wav=encodeChordWav({numberOfChannels:2,length:2,sampleRate:48000,getChannelData:c=>new Float32Array(c?[.25,-.25]:[.5,-.5])});
 const b=Buffer.from(wav,'base64');assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.readUInt16LE(22),2);assert.equal(b.readUInt32LE(24),48000);
 assert.deepEqual([44,46,48,50].map(i=>b.readInt16LE(i)),[16384,8192,-16384,-8192]);
});
