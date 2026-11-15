import {resolveSpokenAlternatives} from './spoken-answer.js';
const url=new URL('../../data/spoken-chord-qualities.json',import.meta.url);
const vocabulary=url.protocol==='file:'?JSON.parse(await(await import('node:fs/promises')).readFile(url,'utf8')):await(await fetch(url)).json();
export function normalizeChordQuality(text){
 return String(text).toLowerCase().replace(/♯|#/g,' sharp ').replace(/♭/g,' flat ').replace(/(\d+)(?:th|st|nd|rd)\b/g,'$1').replace(/[-–,+.!?]/g,' ').split(/\s+/).filter(w=>w&&!vocabulary.ignored.includes(w)).map(w=>vocabulary.words[w]||w).join(' ');
}
export function parseSpokenChord(text,options){
 const raw=String(text).trim().replace(/[.!?]+$/,'');
 const note=value=>resolveSpokenAlternatives([{transcript:value}],{preserveSpelling:true});
 const command=note(raw);if(command?.command)return command;
 const quality=value=>options.find(o=>normalizeChordQuality(o.label)===normalizeChordQuality(value));
 const whole=quality(raw);if(whole)return {quality:whole.quality};
 const words=raw.split(/\s+/);
 for(let n=1;n<=Math.min(3,words.length-1);n++){
  const suffix=quality(words.slice(n).join(' '));if(!suffix)continue;
  const root=note(words.slice(0,n).join(' '));
  if(root?.note!==undefined)return {root:root.note,spelling:root.spelling,quality:suffix.quality};
 }
 // Chord vocabulary must not become a root through the codeword-first-letter rule.
 if(words.some(w=>Object.hasOwn(vocabulary.words,w.toLowerCase())))return null;
 return command?.note!==undefined?{root:command.note,spelling:command.spelling}:null;
}
