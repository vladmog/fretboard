import {STRING_MIDI_BASES} from './music-theory.js';
// One shade per octave measured from the selected root, shared by guitar and bass.
export function pitchColor(midi,root=0){
    const octave=Math.floor((midi-root)/12);
    const gray=[133,157,182,206,231][Math.max(0,Math.min(4,octave-2))];
    return [gray,gray,gray];
}
export function fretAtPosition(position,fretPositions,frets){
    let fret=1;
    while(fret<frets&&position>fretPositions[fret])fret++;
    return fret;
}
export function drawOctaveShading(group,{midiBases=STRING_MIDI_BASES,frets,padding,stringSpacing,totalLength,fretPositions,isVertical,root=0}){
    // A single texture avoids strip seams; each string/fret cell takes its actual note’s octave shade.
    const width=Math.ceil(totalLength),height=Math.ceil((midiBases.length-1)*stringSpacing+20);
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const context=canvas.getContext('2d'),pixels=context.createImageData(width,height);
    const offsets=Array.from({length:width},(_,x)=>fretAtPosition((x+.5)*totalLength/width,fretPositions,frets));
    for(let y=0;y<height;y++){
        const row=Math.max(0,Math.min(midiBases.length-1,Math.round((y+.5-10)/stringSpacing)));
        const base=midiBases[isVertical?row:midiBases.length-1-row];
        for(let x=0;x<width;x++){
            const color=pitchColor(base+offsets[x],root),i=(y*width+x)*4;
            pixels.data[i]=color[0];pixels.data[i+1]=color[1];pixels.data[i+2]=color[2];pixels.data[i+3]=255;
        }
    }
    context.putImageData(pixels,0,0);
    const image=document.createElementNS('http://www.w3.org/2000/svg','image');
    for(const [key,value]of Object.entries({class:'octave-shading','pointer-events':'none','aria-hidden':'true',width:totalLength,height,
        transform:isVertical?`translate(${padding-10} ${padding}) matrix(0 1 1 0 0 0)`:`translate(${padding} ${padding-10})`,href:canvas.toDataURL('image/png')}))image.setAttribute(key,value);
    group.append(image);
}
