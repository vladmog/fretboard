import {compilePrompt} from './prompt-clips.js';
const nativeHost=!!globalThis.webkit?.messageHandlers?.instrument;
const catalog=nativeHost ? await fetch(new URL('../../data/voice-faye.json',import.meta.url)).then(r=>r.ok?r.json():{}).catch(()=>({})) : {};
export const hasBundledVoice=()=>typeof Audio!=='undefined' && Object.keys(catalog.entries||{}).length>0;
export const bundledPrompt=text=>compilePrompt(text,catalog.entries||{});
// WebKit's media loader cannot reliably read custom app URL schemes. Fetch
// through the app handler, then play a local blob URL; cache each small clip.
const media=new Map();
function mediaURL(file){
    if(!media.has(file))media.set(file,fetch(new URL('../../audio/faye/'+file,import.meta.url))
        .then(r=>{if(!r.ok)throw new Error('Missing voice clip');return r.blob();})
        .then(blob=>URL.createObjectURL(blob)).catch(error=>{media.delete(file);throw error;}));
    return media.get(file);
}
let active=null, timer=null, generation=0;
export function cancelBundledVoice(){generation++;clearTimeout(timer);if(active){active.onended=null;active.onerror=null;active.pause();active.removeAttribute('src');active.load();active=null;}}
export function playBundledVoice(clips,{volume,rate},done){
    if(!clips || typeof Audio==='undefined')return false;
    cancelBundledVoice();const token=generation;
    for(const clip of clips)mediaURL(clip.file).catch(()=>{});
    let index=0,finished=false;
    const finish=success=>{if(finished||token!==generation)return;finished=true;cancelBundledVoice();done(success);};
    const next=()=>{
        if(token!==generation)return;
        if(index===clips.length){finish(true);return;}
        const clip=clips[index++];
        timer=setTimeout(async()=>{
            if(token!==generation)return;
            timer=setTimeout(()=>finish(false),15000);
            try {
                const url=await mediaURL(clip.file);
                if(token!==generation)return;
                const audio=new Audio(url);active=audio;
                audio.volume=volume;audio.playbackRate=rate;
                audio.onended=()=>{if(token!==generation)return;clearTimeout(timer);next();};audio.onerror=()=>finish(false);
                await audio.play();
            } catch {finish(false);}
        },clip.pauseMs);
    };
    next();return true;
}
