// Run as an async page script from the repository root in WebKit.
// Exercises real audio rendering; rejects unchanged output for each setting.
if(typeof Tone==='undefined')await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='./macos/vendor/Tone.js';s.onload=resolve;s.onerror=reject;document.head.append(s);});
const {renderChord}=await import('./static/js/core/rendered-chord.js');
const {getDefaults}=await import('./static/js/core/sound.js');
const p={...getDefaults(),reverbWet:0,reverbDecay:.3,release:.2,noteDuration:.3};
const decode=r=>{const bytes=Uint8Array.from(atob(r.wav),c=>c.charCodeAt(0));const view=new DataView(bytes.buffer);let sum=0,hash=0,peak=0;for(let i=44;i<bytes.length;i+=2){const value=view.getInt16(i,true);sum+=value*value;peak=Math.max(peak,Math.abs(value));hash=(Math.imul(hash,31)+value)|0;}return {hash,rms:Math.sqrt(sum/((bytes.length-44)/2))/32768,peak:peak/32768,frames:(bytes.length-44)/4,duration:r.durationMs};};
const baseline=decode(await renderChord(Tone,['C3','E3','G3'],p,1));
const cases={waveform:{oscillatorType:'sine'},attack:{attack:.15},decay:{decay:.05},sustain:{sustain:.6},release:{release:.6},filter:{filterFrequency:400},resonance:{filterQ:5},strum:{strumDelay:.2},duration:{noteDuration:.5},reverb:{reverbWet:.6},reverbDecay:{reverbWet:.6,reverbDecay:1}};
const results={};for(const [name,change]of Object.entries(cases)){const r=decode(await renderChord(Tone,['C3','E3','G3'],{...p,...change},1));if(r.hash===baseline.hash)throw Error('Unchanged waveform for '+name);results[name]=r;}
if(baseline.peak<.01||baseline.peak>1)throw Error('Invalid baseline signal');
return {baseline,results};
