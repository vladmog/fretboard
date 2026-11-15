/** One synthesis definition for live web audio and native chord renders. */
export function createSynthChain(Tone,context,params,noteLevel){
 const filter=new Tone.Filter({context,type:params.filterType,frequency:params.filterFrequency,Q:params.filterQ});
 const reverb=new Tone.Reverb({context,decay:params.reverbDecay,wet:params.reverbWet});
 const limiter=new Tone.Limiter({context,threshold:params.limiterThreshold}).toDestination();
 filter.connect(reverb);reverb.connect(limiter);
 const synth=new Tone.PolySynth({context,voice:Tone.Synth,options:{
  oscillator:{type:params.oscillatorType},
  envelope:{attack:params.attack,decay:params.decay,sustain:params.sustain,release:params.release}
 }}).connect(filter);
 synth.volume.value=params.volume+(noteLevel?20*Math.log10(noteLevel):-Infinity);
 return {filter,reverb,limiter,synth,dispose(){synth.dispose();filter.dispose();reverb.dispose();limiter.dispose();}};
}
