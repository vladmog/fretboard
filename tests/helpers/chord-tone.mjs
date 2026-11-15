// Small transport test double. Real synthesis is separately checked in WebKit.
export function chordTone(){
 const graphs=[];
 class Node{
  constructor(options){this.options=options;this.volume={value:0};this.ready=Promise.resolve();}
  connect(node){this.connected=node;return this;}toDestination(){return this;}dispose(){}
 }
 class Context{
  constructor(channels,seconds,rate){this.channels=channels;this.seconds=seconds;this.rate=rate;this.graph={events:[]};graphs.push(this.graph);}
  async render(){return {numberOfChannels:2,length:8,sampleRate:this.rate,getChannelData:()=>new Float32Array([0,.1,-.1,0,0,0,0,0])};}dispose(){}
 }
 class PolySynth extends Node{constructor(options){super(options);this.graph=options.context.graph;this.graph.synth=options;}triggerAttackRelease(note,duration,at){this.graph.events.push({note,duration,at});}}
 return {graphs,OfflineContext:Context,PolySynth,Synth:class{},Filter:Node,Reverb:Node,Limiter:Node};
}
