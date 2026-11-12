/** Global playback balance, independent of instrument profiles and Gauntlet steps. */
import {createSettingsStore} from './storage.js';
import * as Sound from '../core/sound.js';
const store=createSettingsStore('fretboard-playback-balance',{notes:100,voice:100},s=>{
    for(const [key,max] of [['notes',400],['voice',100]]){
        s[key]=Number.isFinite(Number(s[key]))?Math.max(0,Math.min(max,Number(s[key]))):100;
    }
});
store.load();
Sound.setNoteLevel(store.settings.notes/100);
export function voiceVolume(){return store.settings.voice/100;}
export function renderPlaybackSettings(host,testVoice){
    const group=document.createElement('section');group.className='game-setting-group';
    const heading=document.createElement('p');heading.className='game-setting-label';heading.textContent='Global playback volume';group.append(heading);
    for(const [key,title,max] of [['notes','Musical notes',400],['voice','Voice',100]]){
        const label=document.createElement('label');label.style.display='block';
        const text=document.createElement('span'),input=document.createElement('input');
        input.type='range';input.min='0';input.max=String(max);input.step='5';input.value=store.settings[key];input.setAttribute('aria-label',`${title} volume`);
        input.style.width='100%';
        const refresh=()=>{input.value=store.settings[key];text.textContent=`${title}: ${store.settings[key]}%`;};refresh();
        input.addEventListener('input',()=>{store.settings[key]=Number(input.value);Sound.setNoteLevel(store.settings.notes/100);store.save();refresh();});
        // Other settings panels share the same values.
        input.addEventListener('focus',refresh);
        label.append(text,input);group.append(label);
    }
    const hint=document.createElement('p');hint.className='settings-hint';hint.textContent='Shared by all games and the main app. Notes above 100% boost playback; 0% mutes. Your device volume controls the overall level.';group.append(hint);
    for(const [title,action] of [['Test note',()=>Sound.playNote('C',3)],['Test voice',testVoice]]){
        const button=document.createElement('button');button.type='button';button.className='game-setting-btn';button.textContent=title;button.addEventListener('click',action);group.append(button);
    }
    host.append(group);
}
