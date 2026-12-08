import * as Sound from '../core/sound.js';
import {shapeMapPitch,triadShapeMap,triadMapLayout,triadMapCenter,interpolateTriadLayout,triadAnchorTransition,morphTriadAnchor,triadUnionOutline,morphTriadQuality,morphTriadQualityNotes,chartAnchorAfterQuality,qualityAnchorShift,translateTriadLayout,TRIAD_MAP_TYPES} from '../core/triad-shape-map.js';
import {CHORD_TYPES,INTERVALS,getNoteName,getIntervalColor} from '../core/music-theory.js';
import {createSettingsStore} from './storage.js';
import {setAwaitingAdvance} from './session.js';
const store=createSettingsStore('fretboard-triad-shape-map-settings',{type:'maj',anchor:2,showCenterShape:false,octavesOnly:true,limitFiveFrets:true,strategy:'complete'},s=>{if(!TRIAD_MAP_TYPES.includes(s.type))s.type='maj';if(!Number.isInteger(s.anchor)||s.anchor<0)s.anchor=2;s.anchor=chartAnchorAfterQuality(s.type,s.anchor);s.limitFiveFrets=s.limitFiveFrets!==false;s.showCenterShape=s.showCenterShape===true;s.octavesOnly=s.octavesOnly!==false;delete s.merged;s.strategy=s.strategy==='current'?'current':'complete';});
let anchorPitch=null;
let animationFrame=0,changeQuality=null,changeCenter=null,activeView=0;
const ns='http://www.w3.org/2000/svg';
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;};
function svgEl(tag,attrs,text=''){const n=document.createElementNS(ns,tag);for(const [k,v]of Object.entries(attrs))n.setAttribute(k,v);n.textContent=text;return n;}
function mixColor(a,b,t){
 const rgb=hex=>{const h=hex.slice(1);return (h.length===3?h.split('').map(c=>c+c).join(''):h).match(/../g).map(c=>parseInt(c,16));};
 const aa=rgb(a),bb=rgb(b);return '#'+aa.map((v,i)=>Math.round(v+(bb[i]-v)*t).toString(16).padStart(2,'0')).join('');
}
function marker(parent,p,x,y,center=false){
 if(center&&!store.settings.showCenterShape&&!p.anchor)return;
 const palette=label=>center&&!p.anchor?{fill:'#fff',border:'#555',text:'#111'}:getIntervalColor(label);
 const target=palette(p.label),source=palette(p.fromLabel||p.label),t=p.colorProgress??1;
 const color=Object.fromEntries(['fill','border','text'].map(k=>[k,mixColor(source[k],target[k],t)]));
 const circle=svgEl('circle',{cx:x,cy:y,r:center&&p.anchor?14:12,fill:color.fill,stroke:color.border,'stroke-width':p.anchor?3:2});
 const g=svgEl('g',{opacity:p.alpha??1,'data-note-label':p.label,'data-note-fret':p.fret,'data-note-string':p.string});g.style.cursor='pointer';g.append(circle);
 const text=(label,opacity)=>{const n=svgEl('text',{x,y,opacity,class:'triad-map-tone-text'},label.replaceAll('b','♭').replaceAll('#','♯'));n.style.fill=color.text;g.append(n);};
 if(p.fromLabel&&p.fromLabel!==p.label){text(p.fromLabel,1-t);text(p.label,t);}else text(p.label,1);
 parent.append(g);
}
function diagram(group,layout,centerOpacity=1){
 const svg=svgEl('svg',{viewBox:`${layout.left} ${layout.top} ${layout.width} ${layout.height}`,role:'img',class:'triad-map-diagram','aria-label':`Eight shapes anchored on ${group.anchor}`});
 const backgrounds=svgEl('g',{}),grids=svgEl('g',{}),markers=svgEl('g',{});
 svg.append(backgrounds,grids,markers);
 const visibleMarkers=new Map();
 for(const tile of layout.tiles){
  const g=svgEl('g',{});
  g.append(svgEl('title',{},`${tile.stringCount} strings ${tile.vertical<0?'above':'below'}, ${tile.horizontal<0?'lower':'higher'} frets`));
  backgrounds.append(svgEl('rect',{x:tile.left,y:tile.top,width:tile.right-tile.left,height:tile.bottom-tile.top,fill:'white',stroke:'none'}));
  const firstY=tile.gridY===undefined?tile.top+16:tile.gridY+Math.ceil((tile.top+16-tile.gridY)/layout.stringStep)*layout.stringStep;
  const phaseX=tile.gridX===undefined?tile.left:tile.gridX-layout.fretStep/2;
  const firstX=phaseX+Math.ceil((tile.left-phaseX)/layout.fretStep)*layout.fretStep;
  for(let y=firstY;y<=tile.bottom-16;y+=layout.stringStep)g.append(svgEl('line',{x1:tile.left,x2:tile.right,y1:y,y2:y,class:'triad-map-string'}));
  for(let x=firstX;x<=tile.right;x+=layout.fretStep)g.append(svgEl('line',{x1:x,x2:x,y1:tile.top,y2:tile.bottom,class:'triad-map-fret'}));
  for(const p of tile.positions){
   const key=`${p.x}:${p.y}`;
   if(!visibleMarkers.has(key)||(p.alpha??1)>(visibleMarkers.get(key).alpha??1))visibleMarkers.set(key,p);
  }
  grids.append(g);
 }
 const outline=triadUnionOutline(layout.tiles).map(([x,y,xx,yy])=>`M${x} ${y}L${xx} ${yy}`).join(' ');
 grids.append(svgEl('path',{d:outline,fill:'none',stroke:'#aaa','stroke-width':1}));
 for(const p of layout.renderPositions||visibleMarkers.values())marker(markers,p,p.x,p.y);
 const center=svgEl('g',{opacity:centerOpacity});svg.append(center);
 for(const p of triadMapCenter(store.settings.type,group.anchor)){
  const x=p.fret*layout.fretStep,y=p.string*layout.stringStep;
  marker(center,p,x,y,true);
 }

 return svg;
}
function anchorSelector(){
 const label=el('label','Center note ','game-setting-label'),select=el('select','','game-setting-select');
 CHORD_TYPES[store.settings.type].intervals.forEach((tone,i)=>{const o=el('option',tone.replaceAll('b','♭').replaceAll('#','♯'));o.value=i;select.append(o);});
 select.dataset.anchorSelector='true';select.value=store.settings.anchor;select.addEventListener('change',()=>{if(changeCenter)changeCenter(Number(select.value));else{store.settings.anchor=Number(select.value);store.save();renderTitlePage();}});label.append(select);return label;
}
function selector(){
 const label=el('label','Chord type ','game-setting-label'),select=el('select','','game-setting-select');
 for(const key of TRIAD_MAP_TYPES){const o=el('option',CHORD_TYPES[key].name);o.value=key;select.append(o);}
 select.dataset.qualitySelector='true';select.value=store.settings.type;select.addEventListener('change',()=>{if(changeQuality)changeQuality(select.value);else{store.settings.type=select.value;store.save();renderTitlePage();}});label.append(select);return label;
}
function renderTitlePage(initialMode=0){
 anchorPitch??=60+INTERVALS[CHORD_TYPES[store.settings.type].intervals[store.settings.anchor]];
 cancelAnimationFrame(animationFrame);animationFrame=0;
 setAwaitingAdvance(false);store.load();
 const root=el('section','','triad-map');
 const header=el('header');header.append(el('h1','Chord Shape Map'),selector(),anchorSelector());
 root.append(header);
 const stage=el('div','','triad-map-stage');
 stage.tabIndex=0;stage.setAttribute('role','button');stage.setAttribute('aria-label','Tap to change arrangement. Swipe left or right to change center note.');
 let group=triadShapeMap(store.settings.type,store.settings.strategy)[store.settings.anchor];
 const mergedBounds=TRIAD_MAP_TYPES.flatMap(type=>triadShapeMap(type,store.settings.strategy).map(g=>triadMapLayout(g.shapes,store.settings.limitFiveFrets,'all',store.settings.octavesOnly)));
 const mergedWidth=Math.max(...mergedBounds.map(l=>l.width)),mergedHeight=Math.max(...mergedBounds.map(l=>l.height));
 const makeLayouts=g=>[false,true,'horizontal','all'].map(mode=>{
  const layout=triadMapLayout(g.shapes,store.settings.limitFiveFrets,mode,store.settings.octavesOnly);
  return mode==='all'?{...layout,left:-mergedWidth/2,top:-mergedHeight/2,width:mergedWidth,height:mergedHeight}:layout;
 });
 let layouts=makeLayouts(group);
 let mode=initialMode,busy=false;activeView=mode;
 const views=el('fieldset','','triad-map-views');
 const legend=el('legend','View');views.append(legend);
 const radios=['Split','Top / Bottom','Left / Right','Combined'].map((name,i)=>{
  const label=el('label'),input=el('input');input.type='radio';input.name='triad-map-view';input.value=i;input.checked=i===mode;
  input.addEventListener('change',()=>{if(input.checked)selectView(i);});label.append(input,document.createTextNode(name));views.append(label);return input;
 });
 const syncViews=()=>radios.forEach((input,i)=>{input.checked=i===mode;input.disabled=busy;});
 const draw=(layout,opacity)=>stage.replaceChildren(diagram(group,layout,opacity));
 draw(layouts[mode],mode===0?1:0);
 function advance(){selectView((mode+1)%4);}
 function selectView(target){
  if(busy||target===mode){syncViews();return;}busy=true;syncViews();
  const route=(mode===1&&target===2)||(mode===2&&target===1)?[3,target]:[target];
  const duration=window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:550;
  function segment(){
   const next=route.shift(),from=mode,to=next;let start;
   function frame(now){
    start??=now;const t=duration?Math.min(1,(now-start)/duration):1,ease=t*t*(3-2*t);
    draw(interpolateTriadLayout(layouts[from],layouts[to],ease),(from===0?1:0)*(1-ease)+(to===0?1:0)*ease);
    if(t<1){animationFrame=requestAnimationFrame(frame);return;}
    mode=next;activeView=mode;animationFrame=0;
    if(route.length){segment();return;}
    busy=false;syncViews();
   }
   animationFrame=requestAnimationFrame(frame);
  }
  segment();
 }
 function animateFrame(paint,done,milliseconds=550){
  const duration=window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:milliseconds;let start;
  function frame(now){start??=now;const t=duration?Math.min(1,(now-start)/duration):1;paint(t*t*(3-2*t));
   if(t<1)animationFrame=requestAnimationFrame(frame);else{animationFrame=0;done();}
  }
  animationFrame=requestAnimationFrame(frame);
 }
 changeQuality=type=>{
  if(busy||type===store.settings.type){document.querySelectorAll('[data-quality-selector]').forEach(s=>s.value=store.settings.type);return;}
  busy=true;syncViews();
  const oldType=store.settings.type,oldGroup=group,oldLayouts=layouts;
  const nextAnchor=chartAnchorAfterQuality(type,store.settings.anchor);
  const nextGroup=triadShapeMap(type,store.settings.strategy)[nextAnchor],nextLayouts=makeLayouts(nextGroup);
  const centerPoints=(quality,anchor)=>triadMapCenter(quality,anchor).map(p=>({...p,x:p.fret*layouts[mode].fretStep,y:p.string*layouts[mode].stringStep}));
  const fromCenter=centerPoints(oldType,oldGroup.anchor),toCenter=centerPoints(type,nextGroup.anchor);
  const dx=qualityAnchorShift(oldGroup.anchor,nextGroup.anchor)*oldLayouts[mode].fretStep;
  const displaced=translateTriadLayout(nextLayouts[mode],dx);
  // Leave the viewport centered on the old anchor while the altered tone moves.
  // Extra room is introduced smoothly, so off-center markers remain visible.
  const halfWidth=Math.max(-oldLayouts[mode].left,nextLayouts[mode].width/2+Math.abs(dx));
  displaced.left=-halfWidth;displaced.width=halfWidth*2;
  const shiftedCenter=toCenter.map(p=>({...p,x:p.x+dx}));
  function finish(){
   anchorPitch+=INTERVALS[nextGroup.anchor]-INTERVALS[oldGroup.anchor];
   store.settings.type=type;store.settings.anchor=nextAnchor;store.save();group=nextGroup;layouts=nextLayouts;
   document.querySelectorAll('[data-quality-selector]').forEach(s=>s.value=type);
   document.querySelectorAll('[data-anchor-selector]').forEach(select=>{
    select.replaceChildren(...CHORD_TYPES[type].intervals.map((tone,i)=>{const o=el('option',tone.replaceAll('b','♭').replaceAll('#','♯'));o.value=i;return o;}));select.value=store.settings.anchor;
   });
   draw(layouts[mode],mode===0?1:0);busy=false;syncViews();
  }
  animateFrame(t=>{
   const frame=morphTriadQuality(oldLayouts[mode],displaced,t);
   frame.tiles.forEach((tile,i)=>{tile.gridX=oldLayouts[mode].tiles[i].positions.find(p=>p.anchor).x;});
   const svg=diagram(oldGroup,frame,0);
   // Fret lines stay on the original lattice during the note-change phase.
   if(mode===0)for(const p of morphTriadQualityNotes(fromCenter,shiftedCenter,t))marker(svg,p,p.x,p.y,true);
   stage.replaceChildren(svg);
  },()=>{
   if(!dx){finish();return;}
   animateFrame(t=>{
    const frame=translateTriadLayout(nextLayouts[mode],dx*(1-t));
    frame.left=displaced.left+(nextLayouts[mode].left-displaced.left)*t;
    frame.width=displaced.width+(nextLayouts[mode].width-displaced.width)*t;
    const svg=diagram(oldGroup,frame,0);
    if(mode===0)for(const p of toCenter)marker(svg,p,p.x+dx*(1-t),p.y,true);
    stage.replaceChildren(svg);
   },finish,360);
  });

 };
 changeCenter=index=>{
  if(busy||index===store.settings.anchor){document.querySelectorAll('[data-anchor-selector]').forEach(s=>s.value=store.settings.anchor);return;}
  changeAnchor(index-store.settings.anchor);
 };
 function changeAnchor(direction,destination=null){
  if(busy)return;busy=true;syncViews();
  const oldGroup=group,oldLayouts=layouts;
  const move=destination||triadAnchorTransition(store.settings.type,store.settings.anchor,direction);
  const nextGroup=triadShapeMap(store.settings.type,store.settings.strategy)[move.next],nextLayouts=makeLayouts(nextGroup);
  animateFrame(t=>{
   const frame=morphTriadAnchor(oldLayouts[mode],nextLayouts[mode],move,t);
   const svg=diagram(oldGroup,frame,0);
   if(mode===0){
    const centerMorph=morphTriadAnchor({tiles:[{positions:triadMapCenter(store.settings.type,oldGroup.anchor).map(p=>({...p,x:p.fret*frame.fretStep,y:p.string*frame.stringStep}))}],fretStep:frame.fretStep,stringStep:frame.stringStep},
     {tiles:[{positions:triadMapCenter(store.settings.type,nextGroup.anchor).map(p=>({...p,x:p.fret*frame.fretStep,y:p.string*frame.stringStep}))}]},move,t);
    for(const p of centerMorph.tiles[0].positions)marker(svg,p,p.x,p.y,true);
   }
   stage.replaceChildren(svg);
  },()=>{
   anchorPitch=shapeMapPitch(anchorPitch,move.fret,move.string);
   group=nextGroup;layouts=nextLayouts;store.settings.anchor=move.next;store.save();
   document.querySelectorAll('[data-anchor-selector]').forEach(s=>s.value=move.next);
   draw(layouts[mode],mode===0?1:0);busy=false;syncViews();
  },mode===3?320:550);
 }

 let pointer=null,suppressClick=false;
 stage.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;suppressClick=false;if(busy)return;pointer={id:e.pointerId,x:e.clientX,y:e.clientY,marker:e.target.closest('[data-note-label]')};stage.setPointerCapture(e.pointerId);});
 stage.addEventListener('pointerup',e=>{
  if(!pointer||pointer.id!==e.pointerId)return;const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y,selected=pointer.marker;pointer=null;
  if(Math.abs(dx)>35&&Math.abs(dx)>Math.abs(dy)*1.3){suppressClick=true;changeAnchor(dx<0?1:-1);}
  else if(Math.hypot(dx,dy)>12)suppressClick=true;
  else if(selected){
   suppressClick=true;
   const next=CHORD_TYPES[store.settings.type].intervals.indexOf(selected.dataset.noteLabel);
   const fret=Number(selected.dataset.noteFret),string=Number(selected.dataset.noteString);
   const pitch=shapeMapPitch(anchorPitch,fret,string);
   if(Number.isFinite(pitch))Sound.playNote(getNoteName(((pitch%12)+12)%12),Math.floor(pitch/12)-1).catch(error=>console.warn('Chart note playback failed',error));
   if(next>=0&&Number.isFinite(fret)&&Number.isFinite(string)&&(fret!==0||string!==0||next!==store.settings.anchor))changeAnchor(0,{next,fret,string});
  }
 });
 stage.addEventListener('pointercancel',()=>{pointer=null;suppressClick=true;});
 stage.addEventListener('click',()=>{if(suppressClick){suppressClick=false;return;}advance();});
 stage.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();advance();}else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();changeAnchor(e.key==='ArrowRight'?1:-1);}});

 root.append(views);
 root.append(stage);document.getElementById('game-content').replaceChildren(root);
}

function strategySelector(){
 const label=el('label','Box strategy ','game-setting-label'),select=el('select','','game-setting-select');
 for(const [value,name]of [['current','Current shapes'],['complete','Include every chord tone']]){const option=el('option',name);option.value=value;select.append(option);}
 select.value=store.settings.strategy;
 select.addEventListener('change',()=>{store.settings.strategy=select.value;store.save();renderTitlePage(activeView);const body=label.parentElement;if(body)renderSettings(body);});
 label.append(select);return label;
}
function limitToggle(){
 const label=el('label','','game-setting-label'),input=el('input');input.type='checkbox';input.checked=store.settings.limitFiveFrets;input.disabled=store.settings.strategy==='complete';
 input.addEventListener('change',()=>{store.settings.limitFiveFrets=input.checked;store.save();renderTitlePage();});
 label.append(input,document.createTextNode(' Hide notes beyond five frets'));
 return label;
}
function centerShapeToggle(){
 const label=el('label','','game-setting-label'),input=el('input');input.type='checkbox';input.checked=store.settings.showCenterShape;
 input.addEventListener('change',()=>{store.settings.showCenterShape=input.checked;store.save();renderTitlePage(activeView);});
 label.append(input,document.createTextNode(' Show center inversion shape'));return label;
}
function octaveToggle(){
 const label=el('label','','game-setting-label'),input=el('input');input.type='checkbox';input.checked=store.settings.octavesOnly;
 input.addEventListener('change',()=>{store.settings.octavesOnly=input.checked;store.save();renderTitlePage(activeView);});
 label.append(input,document.createTextNode(' Use octave grid in top-right / bottom-left three-string boxes'));return label;
}
function renderSettings(body){body.replaceChildren(selector(),anchorSelector(),centerShapeToggle(),octaveToggle(),strategySelector(),limitToggle(),el('p',store.settings.strategy==='complete'?'Every-tone mode scans all selected strings and stops at the first complete span. The five-fret cutoff is suspended.':'The five-fret cutoff applies only to the top-right and bottom-left three-string boxes.','settings-hint'),el('p','A movable reference for fourths tuning. Standard guitar shapes crossing G–B need adjustment.','settings-hint'));}
export default {renderTitlePage,renderSettings,cleanup(){anchorPitch=null;changeQuality=null;changeCenter=null;activeView=0;cancelAnimationFrame(animationFrame);animationFrame=0;setAwaitingAdvance(false);}};
