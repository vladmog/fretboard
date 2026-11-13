// Optional native host transport. Browser and desktop playback stay unchanged.
let enabled=false;
let speechEnabled=false;
let nativeVoices=[];
export function configureNativeSpeech(voices){speechEnabled=Array.isArray(voices);nativeVoices=speechEnabled?voices:[];}
export function getNativeVoices(){return speechEnabled?nativeVoices:null;}
export function hasNativeSpeech(){return (speechEnabled||enabled)&&!!globalThis.webkit?.messageHandlers?.instrument;}
let sequence=0;
const pending=new Map();
export function configureNativePlayback(value){enabled=value===true;}
export function hasNativePlayback(){return enabled&&!!globalThis.webkit?.messageHandlers?.instrument;}
export function nativePlayback(message){
    if(!hasNativePlayback())return false;
    globalThis.webkit.messageHandlers.instrument.postMessage({type:'native-playback',...message});
    return true;
}
export function nativeSpeech(text,options,onDone){
    if(!hasNativeSpeech())return false;
    pending.clear(); // A new prompt supersedes any canceled clip sequence.
    const id=++sequence;
    pending.set(id,onDone);
    globalThis.webkit.messageHandlers.instrument.postMessage({type:'native-playback',action:'speak',id,text,...options});
    return true;
}
export function finishNativeSpeech(id,success){const done=pending.get(id);pending.delete(id);done?.(success);}
export function cancelNativeSpeech(){pending.clear();if(hasNativeSpeech())globalThis.webkit.messageHandlers.instrument.postMessage({type:'native-playback',action:'cancel-speech'});}
