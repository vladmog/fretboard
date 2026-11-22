import {STRING_MIDI_BASES} from './music-theory.js';
let sequence=0;
// A fixed pitch scale shared by guitar and bass. No normalization to the current chord.
export function pitchGray(midi){return Math.round(Math.max(125,Math.min(245,125+(midi-24)*2)));}
export function drawOctaveShading(group,{midiBases=STRING_MIDI_BASES,frets,padding,stringSpacing,totalLength,fretPositions,isVertical}){
    const ns='http://www.w3.org/2000/svg',id=++sequence;
    const add=(parent,tag,attrs)=>{const node=document.createElementNS(ns,tag);for(const [key,value]of Object.entries(attrs))node.setAttribute(key,value);parent.append(node);return node;};
    const layer=add(group,'g',{class:'octave-shading','pointer-events':'none','aria-hidden':'true'});
    const defs=add(layer,'defs',{});
    midiBases.forEach((base,index)=>{
        const gradientID=`octave-shading-${id}-${index}`;
        const gradient=add(defs,'linearGradient',{id:gradientID,x1:0,y1:0,x2:isVertical?0:1,y2:isVertical?1:0});
        for(let fret=0;fret<=frets;fret++){
            const fraction=fret===0?0:(fretPositions[fret-1]+fretPositions[fret])/2/totalLength;
            const gray=pitchGray(base+fret);
            add(gradient,'stop',{offset:fraction,'stop-color':`rgb(${gray},${gray},${gray})`});
        }
        const end=pitchGray(base+frets);add(gradient,'stop',{offset:1,'stop-color':`rgb(${end},${end},${end})`});
        const row=isVertical?index:midiBases.length-1-index;
        const low=row===0?-10:(row-.5)*stringSpacing;
        const high=row===midiBases.length-1?row*stringSpacing+10:(row+.5)*stringSpacing;
        add(layer,'rect',{x:padding+(isVertical?low:0),y:padding+(isVertical?0:low),width:isVertical?high-low:totalLength,height:isVertical?totalLength:high-low,fill:`url(#${gradientID})`});
    });
}
