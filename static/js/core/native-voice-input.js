import { resolveSpokenSequence, resolveSpokenAlternatives } from './spoken-answer.js';
// Native recognition adapts to the existing browser-shaped controller. No game
// answers or scores cross the bridge: only transcripts and lifecycle events.
let available=false,sequence=0,session=false;
const requests=new Map();
const post=message=>globalThis.webkit?.messageHandlers?.instrument?.postMessage({type:'native-voice-input',...message});
export function configureNativeVoiceInput(value){available=value===true;}
export function hasNativeVoiceInput(){return available&&!!globalThis.webkit?.messageHandlers?.instrument;}
export function setNativeVoiceSession(enabled){
    if(!hasNativeVoiceInput()||session===enabled)return;
    session=enabled;post({action:'session',enabled});
}
export function receiveNativeVoiceEvent(data){
    const request=requests.get(data.id);
    if(!request)return;
    if(data.expiresAt&&Date.now()>data.expiresAt){request.onerror?.({error:'no-speech'});return;}
    if(data.event==='start'&&!request.continuing)request.onstart?.();
    if(data.event==='error')request.onerror?.({error:data.error,message:data.message});
    if(data.event==='result'){
        const result=[{transcript:data.transcript,confidence:1}];result.isFinal=data.final===true;
        request.receiveResult(result);
    }
}
export class NativeVoiceRecognition {
    constructor(){this.setTimer=setTimeout;this.clearTimer=clearTimeout;this.prefix='';this.lastText='';}
    start(){this.id=++sequence;requests.set(this.id,this);post({action:'listen',id:this.id,phraseGap:this.expectedNoteCount>1?3:1.2});}
    receiveResult(result){
        if(!(this.expectedNoteCount>1)){this.onresult?.({resultIndex:0,results:[result]});return;}
        const text=[this.prefix,result[0].transcript].filter(Boolean).join(' ');
        const notes=resolveSpokenSequence([{transcript:text,confidence:1}]);
        const command=resolveSpokenAlternatives([{transcript:text,confidence:1}])?.command;
        const complete=command||notes?.length>=this.expectedNoteCount;
        const emit=final=>{const value=[{transcript:text,confidence:1}];value.isFinal=final;this.onresult?.({resultIndex:0,results:[value]});};
        if(result.isFinal&&complete){this.clearTimer(this.endpoint);emit(true);return;}
        if(text!==this.lastText){
            this.lastText=text;this.clearTimer(this.endpoint);
            // A brief settling gap preserves a trailing sharp/flat; incomplete
            // phrases get a longer thinking pause, regardless of answer correctness.
            this.endpoint=this.setTimer(()=>{this.abort();emit(true);},complete?600:2800);
        }
        emit(false);
        if(result.isFinal){
            // Apple's endpoint may split a paused answer. Continue silently and
            // retain the earlier notes instead of grading a partial phrase.
            requests.delete(this.id);post({action:'cancel',id:this.id});
            this.prefix=text;this.continuing=true;this.start();
        }
    }
    abort(){this.clearTimer(this.endpoint);requests.delete(this.id);post({action:'cancel',id:this.id});}
}
