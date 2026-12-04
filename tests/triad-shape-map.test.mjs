import test from 'node:test';
import assert from 'node:assert/strict';
import {triadShapeMap,triadMapShape} from '../static/js/core/triad-shape-map.js';
const chords={maj:{'1':0,'3':4,'5':7},min:{'1':0,'b3':3,'5':7},dim:{'1':0,'b3':3,'b5':6},aug:{'1':0,'3':4,'#5':8}};
test('every anchor has eight directional shapes containing only chord tones',()=>{
 for(const [type,tones] of Object.entries(chords)){
  const groups=triadShapeMap(type);assert.equal(groups.length,3);
  for(const group of groups){
   assert.equal(group.shapes.length,8);
   assert.equal(new Set(group.shapes.map(s=>[s.stringCount,s.vertical,s.horizontal].join(':'))).size,8);
   for(const shape of group.shapes){
    if(shape.stringCount===3){
     assert.equal(new Set(shape.positions.map(p=>p.string)).size,3);
     assert.deepEqual(new Set(shape.positions.map(p=>p.label)),new Set(Object.keys(tones)));
    }
    assert.deepEqual(shape.positions.find(p=>p.anchor),{fret:0,string:0,label:group.anchor,anchor:true});
    for(const p of shape.positions){
     assert.ok(p.string*shape.vertical>=0);assert.ok(p.fret*shape.horizontal>=0);
     assert.equal(((tones[group.anchor]+p.fret-5*p.string)%12+12)%12,tones[p.label]);
    }
   }
  }
 }
});
test('root upper-left shapes match the handwritten major-triad reference',()=>{
 const pos=n=>triadMapShape('maj','1',n,-1,-1).positions.map(({label,fret,string})=>[label,fret,string]);
 assert.deepEqual(pos(3),[['1',0,0],['3',-1,-1],['5',-3,-2]]);
 assert.deepEqual(pos(2),[['1',0,0],['5',-5,0],['3',-1,-1],['1',-5,-1]]);
});
test('invalid chart requests fail instead of rendering misleading shapes',()=>{
 assert.throws(()=>triadMapShape('maj','b3',3,1,1));
 assert.throws(()=>triadMapShape('maj','1',4,1,1));
});

test('chart preserves fret columns, string rows and proportional tile sizes',async()=>{
 const {triadMapLayout}=await import('../static/js/core/triad-shape-map.js');
 for(const type of Object.keys(chords))for(const group of triadShapeMap(type)){
  const {tiles,fretStep,stringStep}=triadMapLayout(group.shapes);
  for(const tile of tiles){
   assert.equal(tile.right-tile.left,tile.span*fretStep+32);
   assert.equal(tile.bottom-tile.top,(tile.stringCount-1)*stringStep+32);
   for(const a of tile.positions)for(const b of tile.positions){
    assert.equal(a.x-b.x,(a.fret-b.fret)*fretStep);
    assert.equal(a.y-b.y,(a.string-b.string)*stringStep);
   }
  }
  for(let i=0;i<8;i+=2){assert.equal(tiles[i].top,tiles[i+1].top);assert.equal(tiles[i].bottom,tiles[i+1].bottom);}
  for(let i=0;i<8;i++)for(let j=i+1;j<8;j++){
   const a=tiles[i],b=tiles[j];assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,'tiles must not overlap');
  }
 }
});

test('repeated anchors follow the measured sketch template for every chord and center',async()=>{
 const {triadMapLayout,triadMapCenter}=await import('../static/js/core/triad-shape-map.js');
 const expected=[[-1,-4],[1,-4],[-4,-1],[4,-1],[-4,1],[4,1],[-1,4],[1,4]];
 for(const [type,tones] of Object.entries(chords))for(const group of triadShapeMap(type)){
  const layout=triadMapLayout(group.shapes);
  assert.deepEqual(layout.tiles.map(t=>{const a=t.positions.find(p=>p.anchor);return [a.x/layout.fretStep,a.y/layout.stringStep];}),expected);
  const center=triadMapCenter(type,group.anchor);
  assert.deepEqual(center.map(p=>p.string),[-1,0,1]);
  for(const p of center)assert.equal(((tones[group.anchor]+p.fret-5*p.string)%12+12)%12,tones[p.label]);
 }
 assert.deepEqual(triadMapCenter('maj','1').map(p=>[p.label,p.fret,p.string]),[['3',-1,-1],['1',0,0],['5',0,1]]);
 assert.deepEqual(triadMapCenter('maj','3').map(p=>[p.label,p.fret,p.string]),[['5',-2,-1],['3',0,0],['1',1,1]]);
 assert.deepEqual(triadMapCenter('maj','5').map(p=>[p.label,p.fret,p.string]),[['1',0,-1],['5',0,0],['3',2,1]]);
});

test('opposing three-string boxes include exact octaves of the anchor',async()=>{
 const {triadMapLayout}=await import('../static/js/core/triad-shape-map.js');
 for(const type of Object.keys(chords))for(const group of triadShapeMap(type)){
  triadMapLayout(group.shapes).tiles.forEach((tile,i)=>{
   const octave=tile.positions.filter(p=>p.octave);
   assert.equal(octave.length,[1,6].includes(i)?1:0);
   for(const p of octave){assert.equal(p.label,group.anchor);assert.equal(p.fret-5*p.string,i===1?12:-12);}
  });
 }
});

test('two-string rectangles stop at first anchor-string chord tone and include all enclosed tones',()=>{
 for(const [type,tones] of Object.entries(chords))for(const group of triadShapeMap(type))for(const shape of group.shapes.filter(s=>s.stringCount===2)){
  const mod=n=>(n%12+12)%12;
  const pitches=Object.values(tones);
  let boundary=1;while(!pitches.includes(mod(tones[group.anchor]+boundary*shape.horizontal)))boundary++;
  assert.equal(shape.span,boundary);
  const expected=[];
  for(const string of [0,shape.vertical])for(let step=0;step<=boundary;step++){
   const fret=step?step*shape.horizontal:0;
   const label=Object.keys(tones).find(l=>tones[l]===mod(tones[group.anchor]+fret-5*string));
   if(label)expected.push([label,fret,string]);
  }
  assert.deepEqual(shape.positions.map(p=>[p.label,p.fret,p.string]),expected);
 }
 const lowerLeft=triadMapShape('maj','1',2,1,-1);
 assert.equal(lowerLeft.span,5);
 assert.deepEqual(lowerLeft.positions.map(p=>[p.label,p.fret,p.string]),[['1',0,0],['5',-5,0],['5',0,1],['3',-3,1]]);
});

test('optional five-fret limit only hides distant notes in opposing three-string boxes',async()=>{
 const {triadMapLayout}=await import('../static/js/core/triad-shape-map.js');
 for(const type of Object.keys(chords))for(const group of triadShapeMap(type)){
  const full=triadMapLayout(group.shapes),limited=triadMapLayout(group.shapes,true);
  limited.tiles.forEach((tile,i)=>{
   if(![1,6].includes(i)){assert.deepEqual(tile,full.tiles[i]);return;}
   assert.ok(tile.span<=5);
   assert.equal(tile.span,Math.max(...tile.positions.map(p=>p.fret))-Math.min(...tile.positions.map(p=>p.fret)));
   assert.deepEqual(tile.positions,full.tiles[i].positions.filter(p=>Math.abs(p.fret)<=5));
   assert.ok(tile.positions.some(p=>p.anchor));assert.ok(tile.positions.some(p=>p.octave));
  });
 }
});

test('merged view registers each half at one anchor and keeps halves separate',async()=>{
 const {triadMapLayout}=await import('../static/js/core/triad-shape-map.js');
 for(const type of Object.keys(chords))for(const group of triadShapeMap(type))for(const limited of [false,true]){
  const layout=triadMapLayout(group.shapes,limited,true);
  for(const tile of layout.tiles){
   const a=tile.positions.find(p=>p.anchor);
   assert.deepEqual([a.x,a.y],[0,tile.vertical<0?-32:32]);
   assert.ok(tile.vertical<0?tile.bottom<0:tile.top>0);
   for(const p of tile.positions){assert.equal(p.x-a.x,p.fret*layout.fretStep);assert.equal(p.y-a.y,p.string*layout.stringStep);}
  }
 }
});

test('animated cycle visits fully merged between combined layouts and preserves rigid tile geometry',async()=>{
 const {triadMapLayout,interpolateTriadLayout,triadTransitionRoute}=await import('../static/js/core/triad-shape-map.js');
 assert.deepEqual(triadTransitionRoute(0),[1]);assert.deepEqual(triadTransitionRoute(1),[3,2]);assert.deepEqual(triadTransitionRoute(2),[3]);assert.deepEqual(triadTransitionRoute(3),[0]);
 for(const group of triadShapeMap('maj')){
  const a=triadMapLayout(group.shapes,true),b=triadMapLayout(group.shapes,true,'horizontal');
  for(const tile of triadMapLayout(group.shapes,true,'all').tiles){const p=tile.positions.find(p=>p.anchor);assert.deepEqual([p.x,p.y],[0,0]);}
  b.tiles.forEach(tile=>{const p=tile.positions.find(p=>p.anchor);assert.deepEqual([p.x,p.y],[tile.horizontal*32,0]);assert.ok(tile.horizontal<0?tile.right<0:tile.left>0);});
  for(const t of [0,.25,.5,.75,1]){
   const frame=interpolateTriadLayout(a,b,t);
   frame.tiles.forEach((tile,i)=>{assert.equal(tile.right-tile.left,a.tiles[i].right-a.tiles[i].left);assert.equal(tile.bottom-tile.top,a.tiles[i].bottom-a.tiles[i].top);});
  }
 }
});

test('swipe anchor changes wrap and translate along real chord-tone positions',async()=>{
 const {triadAnchorTransition}=await import('../static/js/core/triad-shape-map.js');
 for(const [type,tones] of Object.entries(chords)){
  const labels={maj:['1','3','5'],min:['1','b3','5'],dim:['1','b3','b5'],aug:['1','3','#5']}[type];
  for(let index=0;index<3;index++)for(const direction of [-1,1]){
   const p=triadAnchorTransition(type,index,direction);
   assert.equal(p.next,(index+direction+3)%3);
   assert.equal(((tones[labels[index]]+p.fret-5*p.string)%12+12)%12,tones[labels[p.next]]);
  }
 }
});

test('asymmetric shapes cannot move the viewport origin and root-to-third pan is diagonal',async()=>{
 const {triadMapLayout,triadAnchorTransition}=await import('../static/js/core/triad-shape-map.js');
 for(const type of Object.keys(chords))for(const group of triadShapeMap(type))for(const mode of [false,true,'horizontal','all']){
  const l=triadMapLayout(group.shapes,true,mode);assert.equal(l.left+l.width/2,0);assert.equal(l.top+l.height/2,0);
 }
 assert.deepEqual(triadAnchorTransition('maj',0,1),{next:1,fret:-1,string:-1});
});

test('swipes morph in place in every view with exact endpoint notes and no shared-note fading',async()=>{
 const {triadMapLayout,triadAnchorTransition,morphTriadAnchor}=await import('../static/js/core/triad-shape-map.js');
 const normalized=ps=>ps.map(p=>[p.label,p.x,p.y]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 for(const type of Object.keys(chords)){
  const groups=triadShapeMap(type);
  for(let index=0;index<3;index++)for(const direction of [-1,1])for(const mode of [false,true,'horizontal','all']){
   const move=triadAnchorTransition(type,index,direction),a=triadMapLayout(groups[index].shapes,true,mode),b=triadMapLayout(groups[move.next].shapes,true,mode);
   const start=morphTriadAnchor(a,b,move,0),end=morphTriadAnchor(a,b,move,1),mid=morphTriadAnchor(a,b,move,.5);
   a.tiles.forEach((tile,i)=>{
    assert.deepEqual(normalized(start.tiles[i].positions),normalized(tile.positions));
    assert.deepEqual(normalized(end.tiles[i].positions),normalized(b.tiles[i].positions));
    for(const p of mid.tiles[i].positions){assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y));assert.ok(p.alpha===1||p.alpha===.5);}
    assert.equal(mid.tiles[i].left,(tile.left+b.tiles[i].left)/2);
   });
  }
 }
});

test('combined outlines have no internal borders between string rows',async()=>{
 const {triadUnionOutline,triadMapLayout}=await import('../static/js/core/triad-shape-map.js');
 const r=[{left:0,right:100,top:0,bottom:60},{left:0,right:100,top:30,bottom:90}];
 assert.ok(triadUnionOutline(r).every(([x,y,xx,yy])=>y!==yy||y===0||y===90));
 for(const mode of [false,true,'horizontal','all'])for(const group of triadShapeMap('maj')){
  const rectangles=triadMapLayout(group.shapes,true,mode).tiles;
  const inside=(x,y)=>rectangles.some(r=>x>r.left&&x<r.right&&y>r.top&&y<r.bottom);
  for(const [x,y,xx,yy] of triadUnionOutline(rectangles)){
   const mx=(x+xx)/2,my=(y+yy)/2,dx=y===yy?0:.001,dy=y===yy?.001:0;
   assert.notEqual(inside(mx+dx,my+dy),inside(mx-dx,my-dy));
  }
 }
});

test('quality changes retain degree identity and morph fifths instead of removing them',async()=>{
 const {triadMapLayout,morphTriadQuality,morphTriadQualityNotes}=await import('../static/js/core/triad-shape-map.js');
 const p={label:'5',string:0,fret:7,x:224,y:0,anchor:false};
 const q={...p,label:'#5',fret:8,x:256};
 const mid=morphTriadQualityNotes([p],[q],.5);
 assert.equal(mid.length,1);assert.equal(mid[0].x,240);assert.equal(mid[0].alpha,1);assert.equal(mid[0].fromLabel,'5');assert.equal(mid[0].label,'#5');
 const norm=ps=>ps.map(p=>[p.label,p.x,p.y]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 for(const from of Object.keys(chords))for(const to of Object.keys(chords))for(let anchor=0;anchor<3;anchor++)for(const mode of [false,true,'horizontal','all']){
  const a=triadMapLayout(triadShapeMap(from)[anchor].shapes,true,mode),b=triadMapLayout(triadShapeMap(to)[anchor].shapes,true,mode);
  for(const [t,expected]of [[0,a],[1,b]])morphTriadQuality(a,b,t).tiles.forEach((tile,i)=>assert.deepEqual(norm(tile.positions),norm(expected.tiles[i].positions)));
 }
});

test('seventh charts support every chord tone as center and produce correct pitches',async()=>{
 const {triadMapCenter,triadAnchorTransition,chartAnchorAfterQuality}=await import('../static/js/core/triad-shape-map.js');
 const seventh={maj7:{'1':0,'3':4,'5':7,'7':11},min7:{'1':0,'b3':3,'5':7,'b7':10},'7':{'1':0,'3':4,'5':7,'b7':10},dim7:{'1':0,'b3':3,'b5':6,'bb7':9},min7b5:{'1':0,'b3':3,'b5':6,'b7':10},minmaj7:{'1':0,'b3':3,'5':7,'7':11},augmaj7:{'1':0,'3':4,'#5':8,'7':11}};
 for(const [type,tones] of Object.entries(seventh)){
  const groups=triadShapeMap(type);assert.equal(groups.length,4);
  groups.forEach((g,index)=>{
   assert.equal(g.shapes.length,8);
   const center=triadMapCenter(type,g.anchor);assert.equal(center.length,4);
   for(const positions of [center,...g.shapes.map(s=>s.positions)])for(const p of positions)assert.equal(((tones[g.anchor]+p.fret-5*p.string)%12+12)%12,tones[p.label]);
   for(const shape of g.shapes.filter(s=>s.stringCount===3))assert.deepEqual(new Set(shape.positions.map(p=>p.label)),new Set(Object.keys(tones)));
   assert.equal(triadAnchorTransition(type,index,1).next,(index+1)%4);
  });
 }
 assert.equal(chartAnchorAfterQuality('maj',3),0);assert.equal(chartAnchorAfterQuality('min',3),0);
 assert.equal(chartAnchorAfterQuality('maj7',3),3);assert.equal(chartAnchorAfterQuality('dim',2),2);
});

test('seventh-centered quality transition fades seventh out and ends on triad root',async()=>{
 const {triadMapLayout,morphTriadQuality,chartAnchorAfterQuality}=await import('../static/js/core/triad-shape-map.js');
 for(const type of ['maj7','min7','7','dim7','min7b5','minmaj7','augmaj7'])for(const target of ['maj','min','dim','aug']){
  const from=triadMapLayout(triadShapeMap(type)[3].shapes,true,'all');
  const to=triadMapLayout(triadShapeMap(target)[chartAnchorAfterQuality(target,3)].shapes,true,'all');
  const mid=morphTriadQuality(from,to,.5),end=morphTriadQuality(from,to,1);
  for(const tile of mid.tiles)for(const p of tile.positions.filter(p=>p.label.endsWith('7')))assert.equal(p.alpha,.5);
  for(const tile of end.tiles){assert.ok(tile.positions.every(p=>!p.label.endsWith('7')));assert.equal(tile.positions.find(p=>p.anchor).label,'1');}
 }
});

test('complete strategy stops at earliest all-tone span and includes every enclosed note',async()=>{
 const {TRIAD_MAP_TYPES,triadMapLayout}=await import('../static/js/core/triad-shape-map.js');
 const {CHORD_TYPES,INTERVALS}=await import('../static/js/core/music-theory.js');
 for(const type of TRIAD_MAP_TYPES)for(const group of triadShapeMap(type,'complete')){
  const labels=CHORD_TYPES[type].intervals;
  for(const s of group.shapes){
   const scan=span=>{const ps=[];for(let step=0;step<=span;step++)for(let row=0;row<s.stringCount;row++){
    const f=step?step*s.horizontal:0,r=row?row*s.vertical:0,pitch=((INTERVALS[group.anchor]+f-5*r)%12+12)%12;
    const label=labels.find(l=>INTERVALS[l]===pitch);if(label)ps.push([label,f,r]);
   }return ps;};
   const expected=scan(s.span);
   assert.deepEqual(s.positions.map(p=>[p.label,p.fret,p.string]),expected);
   assert.equal(new Set(expected.map(p=>p[0])).size,labels.length);
   if(s.span>0)assert.ok(new Set(scan(s.span-1).map(p=>p[0])).size<labels.length);
  }
  const limited=triadMapLayout(group.shapes,true),full=triadMapLayout(group.shapes,false);
  assert.deepEqual(limited,full);
 }
});

test('combined quality morphs match shared markers once across all overlapping boxes',async()=>{
 const {TRIAD_MAP_TYPES,triadMapLayout,morphTriadQuality,triadVisibleNoteGroups,morphTriadQualityNotes}=await import('../static/js/core/triad-shape-map.js');
 const keys=notes=>notes.map(p=>`${p.label}:${p.x}:${p.y}`).sort();
 for(const strategy of ['current','complete'])for(const from of TRIAD_MAP_TYPES)for(const to of TRIAD_MAP_TYPES){
  const oldGroups=triadShapeMap(from,strategy),newGroups=triadShapeMap(to,strategy);
  for(let anchor=0;anchor<Math.min(oldGroups.length,newGroups.length);anchor++){
   const a=triadMapLayout(oldGroups[anchor].shapes,true,'all'),b=triadMapLayout(newGroups[anchor].shapes,true,'all');
   const before=[...triadVisibleNoteGroups(a).values()].flat(),after=[...triadVisibleNoteGroups(b).values()].flat();
   assert.deepEqual(keys(morphTriadQuality(a,b,0).renderPositions),keys(before));
   assert.deepEqual(keys(morphTriadQuality(a,b,1).renderPositions),keys(after));
   const mid=morphTriadQuality(a,b,.5).renderPositions;
   assert.deepEqual(mid,morphTriadQualityNotes(before,after,.5));
   const destinations=mid.filter(p=>p.fromLabel).map(p=>`${p.label}:${p.fret}:${p.string}`);
   assert.equal(new Set(destinations).size,destinations.length,'no destination may be both a moving and ghost marker');
  }
 }
});

test('changed center interval moves on the old grid before the whole chart recenters',async()=>{
 const {triadMapLayout,triadMapCenter,morphTriadQuality,morphTriadQualityNotes,qualityAnchorShift,translateTriadLayout}=await import('../static/js/core/triad-shape-map.js');
 assert.equal(qualityAnchorShift('3','b3'),-1);assert.equal(qualityAnchorShift('b3','3'),1);
 assert.equal(qualityAnchorShift('5','#5'),1);assert.equal(qualityAnchorShift('7','b7'),-1);
 assert.equal(qualityAnchorShift('1','1'),0);assert.equal(qualityAnchorShift('b7','1'),0);
 for(const mode of [false,true,'horizontal','all']){
  const a=triadMapLayout(triadShapeMap('maj','complete')[1].shapes,true,mode);
  const b=triadMapLayout(triadShapeMap('min','complete')[1].shapes,true,mode);
  const shifted=translateTriadLayout(b,-32),mid=morphTriadQuality(a,shifted,.5);
  a.tiles.forEach((tile,i)=>{
   const before=tile.positions.find(p=>p.anchor),after=shifted.tiles[i].positions.find(p=>p.anchor);
   assert.equal(after.x,before.x-32);
   assert.equal(mid.tiles[i].positions.find(p=>p.anchor).x,before.x-16);
  });
  const panMid=translateTriadLayout(b,-16),panEnd=translateTriadLayout(b,0);
  panMid.tiles.forEach((tile,i)=>tile.positions.forEach((p,j)=>{assert.equal(p.x,b.tiles[i].positions[j].x-16);assert.equal(p.y,b.tiles[i].positions[j].y);}));
  assert.deepEqual(panEnd.tiles.map(t=>t.positions),b.tiles.map(t=>t.positions));
 }
 const points=(type,label)=>triadMapCenter(type,label).map(p=>({...p,x:p.fret*32,y:p.string*32}));
 const from=points('maj','3'),to=points('min','b3').map(p=>({...p,x:p.x-32}));
 const halfway=morphTriadQualityNotes(from,to,.5);
 const rootBefore=from.find(p=>p.label==='1'),rootMid=halfway.find(p=>p.label==='1');
 assert.equal(rootMid.x,rootBefore.x);assert.equal(rootMid.y,rootBefore.y);
});

test('shape map pitch retains octaves across repeated pans',async()=>{
 const {shapeMapPitch}=await import('../static/js/core/triad-shape-map.js');
 assert.equal(shapeMapPitch(60,2,-2),72);
 assert.equal(shapeMapPitch(60,-2,2),48);
 assert.equal(shapeMapPitch(72,2,-2),84);
 assert.equal(shapeMapPitch(84,-2,2),72);
 assert.equal(shapeMapPitch(60,-1,-1),64);
});

test('octave grid includes all enclosed chord tones in only the two diagonal boxes',async()=>{
 const awaitTheory=await import('../static/js/core/music-theory.js');
 const {TRIAD_MAP_TYPES,triadShapeMap,triadMapLayout}=await import('../static/js/core/triad-shape-map.js');
 for(const type of TRIAD_MAP_TYPES)for(const group of triadShapeMap(type,'complete')){
  const full=triadMapLayout(group.shapes,false,false),limited=triadMapLayout(group.shapes,false,false,true);
  limited.tiles.forEach((tile,i)=>{
   if(i===1||i===6){
    const {INTERVALS,CHORD_TYPES}=awaitTheory;
    const expected=[];
    for(let row=0;row<=2;row++)for(let col=0;col<=2;col++){
     const fret=col*tile.horizontal,string=row*tile.vertical;
     const pitch=((INTERVALS[group.anchor]+fret-5*string)%12+12)%12;
     const label=CHORD_TYPES[type].intervals.find(l=>INTERVALS[l]%12===pitch);
     if(label)expected.push([fret,string,label]);
    }
    assert.deepEqual(tile.positions.map(p=>[p.fret,p.string,p.label]),expected);
    const a=tile.positions.find(p=>p.anchor),b=tile.positions.find(p=>p.octave);
    assert.equal(Math.abs(b.fret-a.fret-5*(b.string-a.string)),12);
    assert.equal(tile.span,2);
   }else assert.deepEqual(tile,full.tiles[i]);
  });
 }
});
