import {buildChord,CHORD_TYPES} from './music-theory.js';
import {getChordVoicings,getVoicingIntervals} from './chord-voicings.js';
import {getChordPatterns} from './chord-patterns.js';
import {getShellIntervals} from './shell-voicings.js';
import {instrumentConfig} from './voice-leading.js';
import {notePositions} from './nearest-note.js';
const url=new URL('../../data/fretboard-inversions.json',import.meta.url);
export const inversionOptions=url.protocol==='file:'?JSON.parse(await(await import('node:fs/promises')).readFile(url,'utf8')):await(await fetch(url)).json();
export function sanitizeInversionSettings(settings){
 settings.mode=settings.mode==='chord-inversions'?'chord-inversions':'note-finding';
 settings.chordTypes=(Array.isArray(settings.chordTypes)?settings.chordTypes:inversionOptions.defaultChordTypes).filter(k=>inversionOptions.chordTypes.includes(k)&&CHORD_TYPES[k]);
 settings.inversions=(Array.isArray(settings.inversions)?settings.inversions:inversionOptions.inversions).filter(n=>inversionOptions.inversions.includes(n));
 settings.showRootMarker=settings.showRootMarker!==false;
 settings.voicing=settings.voicing==='shell'?'shell':'full';
 settings.stringCount=[2,3,4,'both','all'].includes(settings.stringCount)?settings.stringCount:3;
 settings.stringSet=typeof settings.stringSet==='string'?settings.stringSet:'all';
 return settings;
}
const cache=new Map();
export function inversionQuestions(instrument,types,inversions,preferences={}){
 const {voicing='full',stringCount=3,stringSet='all',showRootMarker=true}=preferences;
 const key=JSON.stringify([instrument,types,inversions,voicing,stringCount,stringSet,showRootMarker]);if(cache.has(key))return cache.get(key);
 const {tuning,bases}=instrumentConfig(instrument),questions=[];
 for(const root of inversionOptions.roots)for(const type of types){
  const chord=buildChord(root,type),groups=new Map();
  const activeVoicing=voicing==='shell'&&getShellIntervals(type).length?'shell':'full';
  const intervals=getVoicingIntervals(chord,activeVoicing);
  const shapes=activeVoicing==='full'&&chord.intervals.length===4
   ?getChordPatterns(chord,tuning,bases,stringCount)
   :stringCount===4?[]:getChordVoicings(chord,tuning,bases,{voicing:activeVoicing,stringCount:stringCount==='all'?'both':stringCount});
  for(const shape of shapes){
   const strings=[...new Set(shape.positions.map(p=>p.string))].sort((a,b)=>b-a);
   if(strings.some((n,i)=>i>0&&n!==strings[i-1]-1))continue;
   if(stringSet!=='all'&&strings.join('-')!==stringSet)continue;
   if(!inversions.includes(shape.inversion))continue;
   const positions=[...shape.positions].sort((a,b)=>b.string-a.string||a.fret-b.fret);
   if(positions.some((p,i)=>i>0&&(p.string>positions[i-1].string||p.midi<=positions[i-1].midi)))continue;
   const anchor=positions.find(p=>p.label==='1');if(!anchor)continue;
   const id=[root,type,shape.inversion,showRootMarker?anchor.string:'any',showRootMarker?anchor.fret:'any',strings.join('-')].join(':');
   if(!groups.has(id))groups.set(id,{id,root,type,chord,inversion:shape.inversion,anchor,requireAnchor:showRootMarker,solution:positions,solutions:[],intervals,voicing:activeVoicing,stringSet:strings.join('-')});
   groups.get(id).solutions.push(positions);
  }
  questions.push(...groups.values());
 }
 cache.set(key,questions);return questions;
}
export function checkInversionStep(question,selected,answer,instrument){
 const position=notePositions(instrument).find(p=>p.string===answer.string&&p.fret===answer.fret);
 if(!position)return {correct:false,message:'Choose a position on the fretboard.'};
 const label=question.chord.noteToInterval[position.midi%12];
 if(!label||!(question.intervals||question.chord.intervals).includes(label))return {correct:false,message:'That note is not in this chord.'};
 const previous=selected.at(-1);
 if(previous&&(position.string>previous.string||position.midi<=previous.midi))return {correct:false,message:'Continue higher on this string or the next thinner string.'};
 if(previous&&position.string<previous.string-1)return {correct:false,message:'Use the next adjacent thinner string; do not skip strings.'};
 if(selected.some(p=>p.midi%12===position.midi%12))return {correct:false,message:'Use each chord tone once.'};
 if(!previous&&label!==question.chord.intervals[question.inversion])return {correct:false,message:'Choose the bass note for the requested inversion.'};
 if(question.requireAnchor!==false&&label==='1'&&(position.string!==question.anchor.string||position.fret!==question.anchor.fret))return {correct:false,message:'Use the marked root position.'};
 const next=[...selected,{...position,label}];
 const solutions=question.solutions||[question.solution];
 if(!solutions.some(shape=>next.every((p,i)=>shape[i]?.string===p.string&&shape[i]?.fret===p.fret)))return {correct:false,message:question.requireAnchor===false?'Use a compact shape on the highlighted strings.':'Use a compact shape from the selected string group, including the marked root.'};
 return {correct:true,complete:next.length===question.solution.length,selected:next};
}
