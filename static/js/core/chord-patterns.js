/** Ordered chord patterns on adjacent strings, allowing multiple tones per string. */
import {getNoteAt,getOctaveAt} from './music-theory.js';
export function getChordPatterns(chord,tuning,bases,stringCount,maxFretSpan=3){
 const count=chord.intervals.length;
 const sizes=stringCount==='all'?[2,3,4]:stringCount==='both'?[2,3]:[stringCount];
 const choices=tuning.map((_,index)=>Array.from({length:16},(_,fret)=>{
  const noteIndex=getNoteAt(index,fret,tuning),label=chord.noteToInterval[noteIndex];
  return {string:tuning.length-index,fret,noteIndex,label,midi:(getOctaveAt(index,fret,bases)+1)*12+noteIndex};
 }).filter(p=>p.label));
 const shapes=[];
 for(const size of sizes){
  if(size>count||size>tuning.length)continue;
  for(let start=0;start<=tuning.length-size;start++){
   const end=start+size-1;
   function visit(index,positions,used,low,high){
    for(const p of choices[index]){
     if(used.has(p.label)||p.midi<=(positions.at(-1)?.midi??-Infinity))continue;
     const nextLow=Math.min(low,p.fret),nextHigh=Math.max(high,p.fret);
     if(nextHigh-nextLow>maxFretSpan)continue;
     const next=[...positions,p],labels=new Set([...used,p.label]);
     if(next.length===count){
      if(index===end)shapes.push({positions:next,low:nextLow,high:nextHigh,bass:next[0],inversion:chord.intervals.indexOf(next[0].label),strings:[...new Set(next.map(n=>n.string))].join('-')});
      continue;
     }
     const remaining=count-next.length;
     if(remaining>end-index)visit(index,next,labels,nextLow,nextHigh);
     if(index<end)visit(index+1,next,labels,nextLow,nextHigh);
    }
   }
   visit(start,[],new Set(),Infinity,-Infinity);
  }
 }
 return shapes.sort((a,b)=>a.low-b.low||a.high-b.high||b.positions[0].string-a.positions[0].string);
}
