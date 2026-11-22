/** Decorative overlay shares the fretboard's coordinate mapping and marker lifetime. */
export function drawFretboardMovement(group,position,source,destination,radius=15,options={}) {
    const ns='http://www.w3.org/2000/svg';
    const overlay=document.createElementNS(ns,'g');
    overlay.setAttribute('class',options.className??'drop-two-movement');overlay.setAttribute('pointer-events','none');
    overlay.setAttribute('aria-label',options.label??'Drop two: original note one octave higher, arrow to lowered note');
    const add=(tag,attrs)=>{const node=document.createElementNS(ns,tag);for(const [k,v]of Object.entries(attrs))node.setAttribute(k,v);overlay.append(node);return node;};
    const a=position(source.string,source.fret),b=position(destination.string,destination.fret);
    const length=Math.hypot(b.x-a.x,b.y-a.y);if(length<1)return;
    const ux=(b.x-a.x)/length,uy=(b.y-a.y)/length;
    const start={x:a.x+ux*(radius+4),y:a.y+uy*(radius+4)};
    const end={x:b.x-ux*(radius+4),y:b.y-uy*(radius+4)};
    add('line',{x1:start.x,y1:start.y,x2:end.x,y2:end.y,stroke:'#777','stroke-width':2});
    add('path',{d:`M ${end.x-ux*9-uy*5} ${end.y-uy*9+ux*5} L ${end.x} ${end.y} L ${end.x-ux*9+uy*5} ${end.y-uy*9-ux*5}`,fill:'none',stroke:'#777','stroke-width':2});
    add('circle',{class:options.originClass??'drop-two-origin',cx:a.x,cy:a.y,r:radius+3,fill:'none',stroke:'#888','stroke-width':2,'stroke-dasharray':'2 4','data-string':source.string,'data-fret':source.fret});
    if(options.originText){
        const label=add('text',{x:a.x,y:a.y,'text-anchor':'middle','dominant-baseline':'central',
            fill:'#555','font-size':13*radius/15,'font-family':'Helvetica Neue, Helvetica, Arial, sans-serif',
            'font-weight':600,stroke:'#e8e8e8','stroke-width':3,'paint-order':'stroke',
            transform:`rotate(${options.textRotation??0} ${a.x} ${a.y})`});
        label.textContent=options.originText;
    }
    group.insertBefore(overlay,group.firstChild);
}
