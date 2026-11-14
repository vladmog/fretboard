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
    if(data.event==='start')request.onstart?.();
    if(data.event==='error')request.onerror?.({error:data.error,message:data.message});
    if(data.event==='result'){
        const result=[{transcript:data.transcript,confidence:1}];result.isFinal=data.final===true;
        request.onresult?.({resultIndex:0,results:[result]});
    }
}
export class NativeVoiceRecognition {
    start(){this.id=++sequence;requests.set(this.id,this);post({action:'listen',id:this.id});}
    abort(){requests.delete(this.id);post({action:'cancel',id:this.id});}
}
