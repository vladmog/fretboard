import {createSynthChain} from './synth-chain.js';
const cache=new Map();
export function encodeChordWav(buffer){
 const channels=buffer.numberOfChannels,frames=buffer.length,rate=buffer.sampleRate;
 const bytes=new Uint8Array(44+frames*channels*2),view=new DataView(bytes.buffer);
 const text=(offset,value)=>{for(let i=0;i<value.length;i++)bytes[offset+i]=value.charCodeAt(i);};
 text(0,'RIFF');view.setUint32(4,bytes.length-8,true);text(8,'WAVE');text(12,'fmt ');view.setUint32(16,16,true);
 view.setUint16(20,1,true);view.setUint16(22,channels,true);view.setUint32(24,rate,true);view.setUint32(28,rate*channels*2,true);view.setUint16(32,channels*2,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,bytes.length-44,true);
 const samples=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
 for(let i=0;i<frames;i++)for(let c=0;c<channels;c++){const sample=Math.max(-1,Math.min(1,samples[c][i]));view.setInt16(44+(i*channels+c)*2,Math.round(sample*(sample<0?32768:32767)),true);}
 let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(binary);
}
export async function renderChord(Tone,notes,params,noteLevel){
 const key=JSON.stringify({notes,params,noteLevel});
 if(cache.has(key))return cache.get(key);
 const render=(async()=>{
  const soundSeconds=(notes.length-1)*params.strumDelay+params.noteDuration+params.release;
  const seconds=soundSeconds+(params.reverbWet>0?params.reverbDecay+0.05:0.05);
  const context=new Tone.OfflineContext(2,seconds,48000);
  const chain=createSynthChain(Tone,context,params,noteLevel);
  try{
   await chain.reverb.ready;
   notes.forEach((note,i)=>chain.synth.triggerAttackRelease(note,params.noteDuration,i*params.strumDelay));
   const rendered=await context.render();
   return {wav:encodeChordWav(rendered),durationMs:seconds*1000};
  }finally{chain.dispose();context.dispose();}
 })();
 cache.set(key,render);while(cache.size>8)cache.delete(cache.keys().next().value);
 try{return await render;}catch(error){cache.delete(key);throw error;}
}
