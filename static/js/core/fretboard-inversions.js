import {buildChord,CHORD_TYPES} from './music-theory.js';
import {getChordVoicings} from './chord-voicings.js';
import {instrumentConfig} from './voice-leading.js';
import {notePositions} from './nearest-note.js';
const url=new URL('../../data/fretboard-inversions.json',import.meta.url);
export const inversionOptions=url.protocol==='file:'?JSON.parse(await(await import('node:fs/promises')).readFile(url,'utf8')):await(await fetch(url)).json();
export function sanitizeInversionSettings(settings){
 settings.mode=settings.mode==='chord-inversions'?'chord-inversions':'note-finding';
 settings.chordTypes=(Array.isArray(settings.chordTypes)?settings.chordTypes:inversionOptions.defaultChordTypes).filter(k=>inversionOptions.chordTypes.includes(k)&&CHORD_TYPES[k]);
 settings.inversions=(Array.isArray(settings.inversions)?settings.inversions:inversionOptions.inversions).filter(n=>inversionOptions.inversions.includes(n));
 return settings;
}
const cache=new Map();
export function inversionQuestions(instrument,types,inversions){
 const key=JSON.stringify([instrument,types,inversions]);if(cache.has(key))return cache.get(key);
 const {tuning,bases}=instrumentConfig(instrument),questions=[];
 for(const root of inversionOptions.roots)for(const type of types){
  const chord=buildChord(root,type),groups=new Map();
  for(const shape of getChordVoicings(chord,tuning,bases,{voicing:'full',stringCount:3,maxFretSpan:5})){
   if(!inversions.includes(shape.inversion))continue;
   const positions=[...shape.positions].sort((a,b)=>b.string-a.string);
   if(positions.some((p,i)=>i>0&&(p.string!==positions[i-1].string-1||p.midi<=positions[i-1].midi)))continue;
   const anchor=positions.find(p=>p.label==='1');if(!anchor)continue;
   const id=[root,type,shape.inversion,anchor.string,anchor.fret].join(':');
   if(!groups.has(id))groups.set(id,{id,root,type,chord,inversion:shape.inversion,anchor,solution:positions});
  }
  questions.push(...groups.values());
 }
 cache.set(key,questions);return questions;
}
export function checkInversionStep(question,selected,answer,instrument){
 const position=notePositions(instrument).find(p=>p.string===answer.string&&p.fret===answer.fret);
 if(!position)return {correct:false,message:'Choose a position on the fretboard.'};
 const label=question.chord.noteToInterval[position.midi%12];
 if(!label)return {correct:false,message:'That note is not in this chord.'};
 const previous=selected.at(-1);
 if(previous&&(position.string>=previous.string||position.midi<=previous.midi))return {correct:false,message:'Continue on a thinner string with a higher note.'};
 if(previous&&position.string!==previous.string-1)return {correct:false,message:'Use the next adjacent thinner string; do not skip strings.'};
 if(selected.some(p=>p.midi%12===position.midi%12))return {correct:false,message:'Use each chord tone once.'};
 if(!previous&&label!==question.chord.intervals[question.inversion])return {correct:false,message:'Choose the bass note for the requested inversion.'};
 if(label==='1'&&(position.string!==question.anchor.string||position.fret!==question.anchor.fret))return {correct:false,message:'Use the marked root position.'};
 const next=[...selected,{...position,label}];
 return {correct:true,complete:next.length===question.chord.notes.length,selected:next};
}
