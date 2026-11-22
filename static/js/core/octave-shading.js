import {STRING_MIDI_BASES} from './music-theory.js';
// A fixed pitch scale shared by guitar and bass. No normalization to the current chord.
export function pitchGray(midi){return Math.round(Math.max(70,Math.min(248,70+(midi-28)*3.5)));}
export function interpolatedOpenPitch(midiBases,index){
    const position=Math.max(0,Math.min(midiBases.length-1,index));
    const lower=Math.floor(position),upper=Math.min(midiBases.length-1,lower+1);
    return midiBases[lower]+(midiBases[upper]-midiBases[lower])*(position-lower);
}
export function drawOctaveShading(group,{midiBases=STRING_MIDI_BASES,frets,padding,stringSpacing,totalLength,fretPositions,isVertical}){
    // A single continuous texture avoids SVG strip seams at fractional display scales.
    const width=Math.ceil(totalLength),height=Math.ceil((midiBases.length-1)*stringSpacing+20);
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const context=canvas.getContext('2d'),pixels=context.createImageData(width,height);
    const centers=[0,...Array.from({length:frets},(_,i)=>(fretPositions[i]+fretPositions[i+1])/2),totalLength];
    const offsets=new Float32Array(width);
    let segment=0;
    for(let x=0;x<width;x++){
        const along=(x+.5)*totalLength/width;
        while(segment<centers.length-2&&along>centers[segment+1])segment++;
        offsets[x]=Math.min(frets,segment+(along-centers[segment])/(centers[segment+1]-centers[segment]));
    }
    for(let y=0;y<height;y++){
        const row=(y+.5-10)/stringSpacing;
        const base=interpolatedOpenPitch(midiBases,isVertical?row:midiBases.length-1-row);
        for(let x=0;x<width;x++){
            const gray=pitchGray(base+offsets[x]),i=(y*width+x)*4;
            pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=gray;pixels.data[i+3]=255;
        }
    }
    context.putImageData(pixels,0,0);
    const image=document.createElementNS('http://www.w3.org/2000/svg','image');
    for(const [key,value]of Object.entries({class:'octave-shading','pointer-events':'none','aria-hidden':'true',width:totalLength,height,
        transform:isVertical?`translate(${padding-10} ${padding}) matrix(0 1 1 0 0 0)`:`translate(${padding} ${padding-10})`,href:canvas.toDataURL('image/png')}))image.setAttribute(key,value);
    group.append(image);
}
