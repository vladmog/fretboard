import {CHORD_TYPES,INTERVALS} from './music-theory.js';
export const TRIAD_MAP_TYPES=['maj','min','dim','aug','maj7','min7','7','dim7','min7b5','minmaj7','augmaj7'];
/** Diagram strings run high to low from top to bottom; fret numbers increase rightward. */
export function triadMapShape(type,anchorLabel,stringCount,vertical,horizontal,strategy='current'){
 const chord=CHORD_TYPES[type];
 if(!TRIAD_MAP_TYPES.includes(type)||!chord.intervals.includes(anchorLabel)||![2,3].includes(stringCount)||![-1,1].includes(vertical)||![-1,1].includes(horizontal))throw new Error('Invalid shape map request');
 const anchor={fret:0,string:0,label:anchorLabel,anchor:true};
 const anchorPitch=INTERVALS[anchorLabel];
 if(strategy==='complete'){
  const positions=[],found=new Set();
  for(let step=0;step<=12;step++){
   const fret=step===0?0:step*horizontal;
   for(let row=0;row<stringCount;row++){
    const string=row===0?0:row*vertical,pitch=((anchorPitch+fret-5*string)%12+12)%12;
    const label=chord.intervals.find(l=>INTERVALS[l]%12===pitch);
    if(label){positions.push({fret,string,label,anchor:step===0&&row===0});found.add(label);}
   }
   if(found.size===chord.intervals.length)return {positions,span:step,distance:positions.reduce((n,p)=>n+Math.abs(p.fret),0),anchorLabel,stringCount,vertical,horizontal,strategy};
  }
  throw new Error('Complete chord span not found');
 }

 // Two-string boxes are bounded by the first chord tone on the anchor string,
 // not by the smallest three-note fingering. Include every tone in that rectangle.
 if(stringCount===2){
  const pitchAt=(fret,string)=>((anchorPitch+fret-5*string)%12+12)%12;
  const labelAt=(fret,string)=>chord.intervals.find(label=>INTERVALS[label]%12===pitchAt(fret,string));
  let span=1;
  while(span<12&&!labelAt(span*horizontal,0))span++;
  const positions=[];
  for(let row=0;row<2;row++)for(let step=0;step<=span;step++){
   const string=row===0?0:vertical,fret=step===0?0:step*horizontal;
   const label=labelAt(fret,string);
   if(label)positions.push({fret,string,label,anchor:row===0&&step===0});
  }
  return {positions,span,distance:positions.reduce((n,p)=>n+Math.abs(p.fret),0),anchorLabel,stringCount,vertical,horizontal};
 }
 const other=chord.intervals.filter(label=>label!==anchorLabel);
 const choices=other.map(label=>{
  const result=[];
  for(let row=0;row<stringCount;row++)for(let step=0;step<=12;step++){
   const string=row===0?0:row*vertical,fret=step===0?0:step*horizontal;
   if(!row&&!step)continue;
   const pitch=((anchorPitch+fret-5*string)%12+12)%12;
   if(pitch===INTERVALS[label]%12)result.push({fret,string,label,anchor:false});
  }
  return result;
 });
 const candidates=[];
 function collect(index,positions){
  if(index<choices.length){for(const note of choices[index])collect(index+1,[...positions,note]);return;}
  if(new Set(positions.map(p=>p.string)).size!==stringCount)return;
  const span=Math.max(...positions.map(p=>p.fret))-Math.min(...positions.map(p=>p.fret));
  const distance=positions.reduce((n,p)=>n+Math.abs(p.fret),0);
  candidates.push({positions,span,distance});
 }
 collect(0,[anchor]);
 candidates.sort((a,b)=>a.span-b.span||a.distance-b.distance);
 if(!candidates.length)throw new Error('No triad shape found');
 return {...candidates[0],anchorLabel,stringCount,vertical,horizontal};
}
export function triadShapeMap(type,strategy='current'){
 return CHORD_TYPES[type].intervals.map(anchor=>({anchor,shapes:[
  triadMapShape(type,anchor,3,-1,-1,strategy),triadMapShape(type,anchor,3,-1,1,strategy),
  triadMapShape(type,anchor,2,-1,-1,strategy),triadMapShape(type,anchor,2,-1,1,strategy),
  triadMapShape(type,anchor,2,1,-1,strategy),triadMapShape(type,anchor,2,1,1,strategy),
  triadMapShape(type,anchor,3,1,-1,strategy),triadMapShape(type,anchor,3,1,1,strategy)
 ]}));
}

// Schematic anchor locations measured from the handwritten chart (see docs/triad-map-analysis).
// Whitespace separates independent mini-fretboards; these are not global pitch coordinates.
export const TRIAD_MAP_ANCHORS=[[-1,-4],[1,-4],[-4,-1],[4,-1],[-4,1],[4,1],[-1,4],[1,4]];
export function triadMapCenter(type,anchorLabel){
 const labels=CHORD_TYPES[type]?.intervals;
 if(!TRIAD_MAP_TYPES.includes(type)||!labels.includes(anchorLabel))throw new Error('Invalid center request');
 const index=labels.indexOf(anchorLabel),pitch=INTERVALS[anchorLabel];
 if(labels.length===4){
  const others=labels.filter(l=>l!==anchorLabel),candidates=[];
  const wrap=n=>((n+6)%12+12)%12-6;
  for(const rows of [[-1,0,1],[-1,1,0],[0,-1,1],[0,1,-1],[1,-1,0],[1,0,-1]]){
   const notes=[{label:anchorLabel,fret:0,string:0,anchor:true},...others.map((label,i)=>({label,fret:wrap(INTERVALS[label]-pitch+5*rows[i]),string:rows[i],anchor:false}))];
   candidates.push(notes);
  }
  candidates.sort((a,b)=>Math.max(...a.map(p=>Math.abs(p.fret)))-Math.max(...b.map(p=>Math.abs(p.fret)))||a.reduce((n,p)=>n+Math.abs(p.fret),0)-b.reduce((n,p)=>n+Math.abs(p.fret),0));
  return candidates[0];
 }

 return [-1,0,1].map(string=>{
  const label=string===0?anchorLabel:labels[(index+(string<0?1:2))%3];
  const delta=INTERVALS[label]-pitch+5*string;
  const fret=((delta+6)%12+12)%12-6;
  return {label,string,fret,anchor:string===0};
 });
}
// Fixed anchors first, then actual chord-tone offsets and bounds. One shared grid throughout.
export function triadMapLayout(shapes,limitFiveFrets=false,merged=false,octavesOnly=false){
 const fretStep=32,stringStep=32,pad=16;
 const tiles=shapes.map((shape,i)=>{
  const [fret,string]=TRIAD_MAP_ANCHORS[i];
  const ox=merged==='horizontal'?shape.horizontal*32:merged?0:fret*fretStep;
  const oy=merged==='horizontal'||merged==='all'?0:merged?(shape.vertical<0?-32:32):string*stringStep;
  // In this diagram thinner strings run upward: up two/right two is +12;
  // down two/left two is -12. Keep the quiz's three-tone shapes unchanged.
  const limited=shape.strategy!=='complete'&&limitFiveFrets&&shape.stringCount===3&&shape.vertical===-shape.horizontal;
  const notes=shape.positions.filter(p=>!limited||Math.abs(p.fret)<=5);
  if(shape.strategy!=='complete'&&shape.stringCount===3&&shape.vertical===-shape.horizontal){
   notes.push({fret:2*shape.horizontal,string:2*shape.vertical,label:shape.anchorLabel,anchor:false,octave:true});
  }
  if(octavesOnly&&shape.stringCount===3&&shape.vertical===-shape.horizontal){
   notes.length=0;
   // Include every chord tone in the inclusive 3-by-3 octave rectangle.
   const labels=shapes.flatMap(s=>s.positions.map(p=>p.label));
   for(let row=0;row<=2;row++)for(let col=0;col<=2;col++){
    const fret=col*shape.horizontal,string=row*shape.vertical;
    const pitch=((INTERVALS[shape.anchorLabel]+fret-5*string)%12+12)%12;
    const label=labels.find(label=>INTERVALS[label]%12===pitch);
    if(label)notes.push({fret,string,label,anchor:row===0&&col===0,octave:row===2&&col===2});
   }
  }
  const positions=notes.map(p=>({...p,x:ox+p.fret*fretStep,y:oy+p.string*stringStep}));
  const minX=Math.min(...positions.map(p=>p.x));
  const maxX=Math.max(...positions.map(p=>p.x));
  const left=minX-pad,right=maxX+pad;
  const endY=oy+(shape.stringCount-1)*shape.vertical*stringStep;
  const top=Math.min(oy,endY)-pad,bottom=Math.max(oy,endY)+pad;
  return {...shape,span:(right-left-2*pad)/fretStep,positions,left,right,top,bottom};
 });
 const left=Math.min(...tiles.map(t=>t.left))-8,right=Math.max(...tiles.map(t=>t.right))+8;
 const top=Math.min(...tiles.map(t=>t.top))-8,bottom=Math.max(...tiles.map(t=>t.bottom))+8;
 // Keep the anchor origin at the visual center even when shapes are asymmetric.
 const halfWidth=Math.max(Math.abs(left),Math.abs(right)),halfHeight=Math.max(Math.abs(top),Math.abs(bottom));
 return {tiles,left:-halfWidth,top:-halfHeight,width:halfWidth*2,height:halfHeight*2,fretStep,stringStep};
}

export function interpolateTriadLayout(from,to,t){
 const lerp=(a,b)=>a+(b-a)*t;
 const out={...from};
 for(const k of ['left','top','width','height'])out[k]=lerp(from[k],to[k]);
 out.tiles=from.tiles.map((a,i)=>{const b=to.tiles[i],tile={...a};
  for(const k of ['left','right','top','bottom'])tile[k]=lerp(a[k],b[k]);
  tile.positions=a.positions.map((p,j)=>({...p,x:lerp(p.x,b.positions[j].x),y:lerp(p.y,b.positions[j].y)}));return tile;
 });return out;
}
export function triadTransitionRoute(current){return current===0?[1]:current===1?[3,2]:current===2?[3]:[0];}

export function triadAnchorTransition(type,index,direction){
 const labels=CHORD_TYPES[type].intervals,next=(index+direction+labels.length)%labels.length;
 const destination=triadMapCenter(type,labels[index]).find(p=>p.label===labels[next]);
 return {next,fret:destination.fret,string:destination.string};
}

// Match notes in physical fret/string space, not by their array index.
export function morphTriadAnchor(from,to,move,t){
 const lerp=(a,b)=>a+(b-a)*t,dx=move.fret*from.fretStep,dy=move.string*from.stringStep;
 const result={...from};
 for(const k of ['left','top','width','height'])result[k]=lerp(from[k],to[k]);
 result.tiles=from.tiles.map((a,i)=>{
  const b=to.tiles[i],tile={...a};
  for(const k of ['left','right','top','bottom'])tile[k]=lerp(a[k],b[k]);
  const key=(p,x=p.x,y=p.y)=>`${p.label}:${x}:${y}`;
  const targets=new Map(b.positions.map(p=>[key(p,p.x+dx,p.y+dy),p]));
  const notes=[];
  for(const p of a.positions){const match=targets.get(key(p));
   notes.push({...p,anchor:match?(t<.5?p.anchor:match.anchor):p.anchor,x:p.x-dx*t,y:p.y-dy*t,alpha:match?1:1-t});
   if(match)targets.delete(key(p));
  }
  for(const p of targets.values())notes.push({...p,x:p.x+dx*(1-t),y:p.y+dy*(1-t),alpha:t});
  tile.positions=notes.filter(p=>p.alpha>0);
  const anchor=a.positions.find(p=>p.anchor);
  tile.gridX=anchor.x-dx*t;tile.gridY=anchor.y-dy*t;
  return tile;
 });return result;
}

// Outline the union of rectangles, never their overlapping internal edges.
export function triadUnionOutline(rectangles){
 const xs=[...new Set(rectangles.flatMap(r=>[r.left,r.right]))].sort((a,b)=>a-b);
 const ys=[...new Set(rectangles.flatMap(r=>[r.top,r.bottom]))].sort((a,b)=>a-b);
 const filled=ys.slice(1).map((_,j)=>xs.slice(1).map((_,i)=>{
  const x=(xs[i]+xs[i+1])/2,y=(ys[j]+ys[j+1])/2;
  return rectangles.some(r=>x>r.left&&x<r.right&&y>r.top&&y<r.bottom);
 }));
 const segments=[];
 for(let j=0;j<ys.length-1;j++)for(let i=0;i<xs.length-1;i++)if(filled[j][i]){
  const x=xs[i],xx=xs[i+1],y=ys[j],yy=ys[j+1];
  if(!filled[j-1]?.[i])segments.push([x,y,xx,y]);
  if(!filled[j+1]?.[i])segments.push([x,yy,xx,yy]);
  if(!filled[j][i-1])segments.push([x,y,x,yy]);
  if(!filled[j][i+1])segments.push([xx,y,xx,yy]);
 }
 return segments;
}

export function morphTriadQualityNotes(from,to,t){
 if(t<=0)return from.map(p=>({...p,alpha:1}));
 if(t>=1)return to.map(p=>({...p,alpha:1}));
 const family=label=>label.replace(/[b#]/g,''),remaining=new Set(to),notes=[];
 for(const p of from){
  const candidates=[...remaining].filter(q=>family(q.label)===family(p.label)&&q.string===p.string);
  candidates.sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x));const q=candidates[0];
  if(q){remaining.delete(q);notes.push({...q,x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,alpha:1,fromLabel:p.label,colorProgress:t});}
  else notes.push({...p,alpha:1-t});
 }
 for(const q of remaining)notes.push({...q,alpha:t});
 return notes.filter(p=>p.alpha>0);
}
export function triadVisibleNoteGroups(layout){
 const groups=new Map();
 for(const tile of layout.tiles){
  const anchor=tile.positions.find(p=>p.anchor),id=`${anchor.x}:${anchor.y}`;
  if(!groups.has(id))groups.set(id,new Map());
  const notes=groups.get(id);
  for(const p of tile.positions){const key=`${p.label}:${p.x}:${p.y}`;if(!notes.has(key)||p.anchor)notes.set(key,p);}
 }
 return new Map([...groups].map(([id,notes])=>[id,[...notes.values()]]));
}
export function morphTriadQuality(from,to,t){
 const result={...from};
 for(const k of ['left','top','width','height'])result[k]=from[k]+(to[k]-from[k])*t;
 result.tiles=from.tiles.map((a,i)=>{
  const b=to.tiles[i],tile={...a};
  for(const k of ['left','right','top','bottom'])tile[k]=a[k]+(b[k]-a[k])*t;
  tile.positions=morphTriadQualityNotes(a.positions,b.positions,t);return tile;
 });
 // Overlapping boxes are one visual board. Match their shared markers once,
 // otherwise a box can fade in a note that another box is already sliding.
 const before=[...triadVisibleNoteGroups(from).values()],after=[...triadVisibleNoteGroups(to).values()];
 result.renderPositions=before.flatMap((notes,i)=>morphTriadQualityNotes(notes,after[i]||[],t));
 return result;
}

export function chartAnchorAfterQuality(type,index){return index<CHORD_TYPES[type].intervals.length?index:0;}

export function qualityAnchorShift(oldLabel,newLabel){
 if(oldLabel.replace(/[b#]/g,'')!==newLabel.replace(/[b#]/g,''))return 0;
 return INTERVALS[newLabel]-INTERVALS[oldLabel];
}
export function translateTriadLayout(layout,dx){
 const result={...layout,tiles:layout.tiles.map(tile=>({...tile,left:tile.left+dx,right:tile.right+dx,
  positions:tile.positions.map(p=>({...p,x:p.x+dx})),gridX:tile.positions.find(p=>p.anchor).x+dx}))};
 if(layout.renderPositions)result.renderPositions=layout.renderPositions.map(p=>({...p,x:p.x+dx}));
 return result;
}

// Uniform fourths: one fret raises a semitone; one diagram row down lowers five.
export function shapeMapPitch(anchorPitch,fret,string){return anchorPitch+fret-5*string;}
