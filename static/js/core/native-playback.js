// Optional native host transport. Browser and desktop playback stay unchanged.
let enabled=false;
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
    if(!hasNativePlayback())return false;
    const id=++sequence;
    pending.set(id,onDone);
    nativePlayback({action:'speak',id,text,...options});
    return true;
}
export function finishNativeSpeech(id,success){const done=pending.get(id);pending.delete(id);done?.(success);}
export function cancelNativeSpeech(){pending.clear();nativePlayback({action:'cancel-speech'});}
