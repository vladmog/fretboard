import {createFretboard} from '../core/fretboard.js';
import {inversionQuestions,checkInversionStep,inversionOptions} from '../core/fretboard-inversions.js';
import {inversionName} from '../core/chord-voicings.js';
import {instrumentConfig} from '../core/voice-leading.js';
import {CHORD_TYPES,getIntervalColor} from '../core/music-theory.js';
import {attachRegionLayout} from './region-layout.js';
import {beginPracticeQuestion} from './practice-log.js';
import {routeNextRound} from './round-routing.js';
import {gameState,setAwaitingAdvance} from './session.js';
import * as Sound from '../core/sound.js';
import * as Voice from './voice.js';
const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;e.className=cls;return e;};
const button=(text,fn)=>{const b=el('button',text);b.type='button';b.addEventListener('click',fn);return b;};
export function createFretboardInversions(getSettings,getInstrument){
 let active=false,practicing=false,solved=false,hint=false,q,selected=[],board,detach,status,counter,log,count=0,last='';
 function cleanup(){practicing=false;active=false;solved=false;detach?.();detach=null;board=null;Voice.cancel();setAwaitingAdvance(false);}
 function paint(){
  board?.clearMarkers();if(!q)return;
  if(getSettings().showRootMarker!==false&&!selected.some(p=>p.string===q.anchor.string&&p.fret===q.anchor.fret)){
   const rootHint=board?.setMarker(q.anchor.string,q.anchor.fret,{color:'none',borderColor:getIntervalColor('1').border,borderWidth:3});
   rootHint?.classList.add('inversion-root-placeholder');
  }
  if(hint&&!solved)(q.solutions.find(shape=>selected.every((p,i)=>shape[i].string===p.string&&shape[i].fret===p.fret))||q.solution).forEach(p=>{if(getSettings().showRootMarker!==false&&p.string===q.anchor.string&&p.fret===q.anchor.fret)return;const marker=board?.setMarker(p.string,p.fret,{color:'none',borderColor:'#555',borderWidth:3});marker?.classList.add('inversion-hint-marker');});
  selected.forEach(p=>{const colors=p.label==='1'?{fill:'#000',border:getIntervalColor('1').border,text:'#fff'}:getIntervalColor(p.label);board?.setMarker(p.string,p.fret,{text:q.chord.noteSpelling[p.midi%12],color:colors.fill,borderColor:colors.border,borderWidth:p.label==='1'?3:2,textColor:colors.text});});
 }
 function replay(){if(active)Voice.speak(`${Voice.spokenNote(q.root)} ${CHORD_TYPES[q.type].name}. ${inversionName(q.chord,q.inversion)}.`);}
 function answer(position){
  if(!active||solved)return;
  const result=checkInversionStep(q,selected,position,getInstrument());
  if(!result.correct){log(false);status.textContent=result.message;if(gameState.soundEnabled)Sound.playError();return;}
  selected=result.selected;solved=result.complete;
  if(solved){log(true);count++;counter.textContent=`${count} answered`;status.textContent='Correct';setAwaitingAdvance(true);if(gameState.soundEnabled)Sound.playSuccess();}
  else status.textContent=`${selected.length} of ${q.solution.length} notes entered`;
  paint();
 }
 function round(){
  if(routeNextRound())return;
  cleanup();practicing=true;const settings=getSettings(),all=inversionQuestions(getInstrument(),settings.chordTypes,settings.inversions,settings);
  if(!all.length){document.getElementById('game-content').replaceChildren(el('p','No playable questions for these choices. Select a chord type and an available inversion.'));return false;}
  const pool=all.length>1?all.filter(item=>item.id!==last):all;q=pool[Math.floor(Math.random()*pool.length)];last=q.id;selected=[];active=true;solved=false;hint=false;
  log=beginPracticeQuestion('fretboard-chord-inversions',[getInstrument(),q.type,String(q.inversion),q.root]);
  const root=el('div','','note-region-round inversion-drill-round'),panel=el('div','','note-region-controls');
  root.dataset.stringGroup=q.stringSet;
  const heading=el('h2',`${q.root} ${CHORD_TYPES[q.type].name}`),target=el('p',`${inversionName(q.chord,q.inversion)}${q.voicing==='shell'?' · Shell':''}`,'note-region-target');
  status=el('p',`Enter ${q.solution.length} notes on adjacent strings, thickest to thinnest.${settings.showRootMarker!==false?' Include the marked root.':''}`,'voice-leading-feedback');status.setAttribute('role','status');
  counter=el('p',`${count} answered`,'game-round-counter');
  const actions=el('div','','inversion-drill-actions');
  const hintButton=button('Hint',()=>{if(!solved){hint=!hint;hintButton.setAttribute('aria-pressed',String(hint));paint();}});hintButton.setAttribute('aria-pressed','false');
  actions.append(hintButton,button('Clear',()=>{if(!solved){selected=[];status.textContent='Enter the bass note first.';paint();}}),button('Repeat',replay));
  panel.append(heading,target,status,actions,counter,el('p','Tap positions. For instrument input, select the string you are playing in Audio Controls.','settings-hint'));
  const host=el('div','','voice-leading-board');host.setAttribute('aria-label','Enter chord inversion from thickest to thinnest string');root.append(panel,host);document.getElementById('game-content').replaceChildren(root);
  detach=attachRegionLayout(root,host,mobile=>{host.replaceChildren();board=createFretboard(host,{tuning:instrumentConfig(getInstrument()).tuning,frets:15,emphasizedStrings:q.solution.map(p=>p.string),vertical:mobile,screenRotation:mobile?-(Number(root.dataset.markerTextRotation)||0):undefined,markerTextRotation:mobile?Number(root.dataset.markerTextRotation)||0:0});board.onFretClick((string,fret)=>answer({string,fret}));paint();});
  replay();return true;
 }
 return {cleanup,refreshSettings(){if(practicing)return round();},repeatQuestion:replay,startRound(){count=0;last='';return round();},continueRound:round,advance(){if(solved)return round();},handleInstrument(event){if(event.type==='position'){answer(event);return status?.textContent||'Choose a fretboard position.';}if(event.type==='note')return 'Select the played string or tap the fretboard position.';}};
}
export function renderInversionSettings(body,settings,save,instrument='guitar',refresh){
 const rootLabel=el('label','','note-region-limit-toggle'),rootToggle=el('input');rootToggle.type='checkbox';rootToggle.checked=settings.showRootMarker!==false;rootToggle.setAttribute('aria-label','Show root marker');
 rootToggle.addEventListener('change',()=>{settings.showRootMarker=rootToggle.checked;save();});rootLabel.append(rootToggle,document.createTextNode('Show root marker'));body.append(rootLabel);
 const selectSetting=(key,title,choices)=>{
  const label=el('label',title,'game-setting-label'),select=el('select','','game-setting-select');select.setAttribute('aria-label',title);
  for(const [value,text] of choices){const option=el('option',text);option.value=String(value);select.append(option);}
  select.value=String(settings[key]);select.addEventListener('change',()=>{settings[key]=key==='stringCount'&&!['both','all'].includes(select.value)?Number(select.value):select.value;if(key!=='stringSet')settings.stringSet='all';save();if(refresh)refresh();else{body.replaceChildren();renderInversionSettings(body,settings,save,instrument);}});label.append(select);body.append(label);
 };
 selectSetting('voicing','Voicing',[['full','Full chord'],['shell','Shell voicing']]);
 selectSetting('stringCount','Pattern strings',[[3,'Three strings'],[2,'Two strings'],[4,'Four strings'],['both','Two and three strings'],['all','Two, three and four strings']]);
 const groups=[...new Set(inversionQuestions(instrument,settings.chordTypes,settings.inversions,{...settings,stringSet:'all'}).map(q=>q.stringSet))].sort().reverse();
 selectSetting('stringSet','String group',[['all','Any adjacent group'],...groups.map(s=>[s,`Strings ${s}`])]);
 for(const [key,title,values]of [['chordTypes','Chord types',inversionOptions.chordTypes],['inversions','Inversions',inversionOptions.inversions]]){
  const group=el('div','','game-setting-group');group.append(el('p',title,'game-setting-label'));
  for(const value of values){const label=el('label','','note-region-limit-toggle'),input=el('input');input.type='checkbox';input.checked=settings[key].includes(value);
   input.addEventListener('change',()=>{settings[key]=input.checked?[...settings[key],value]:settings[key].filter(v=>v!==value);settings.stringSet='all';save();refresh?.();});
   label.append(input,document.createTextNode(key==='chordTypes'?CHORD_TYPES[value].name:inversionName(null,value)));group.append(label);
  }body.append(group);
 }
 body.append(el('p','Uses compact patterns on adjacent strings, with multiple notes per string when needed. Full seventh chords keep all four notes. Only shapes within a three-fret span are offered; some chord and string-count combinations have no shape. Shells omit the fifth.','settings-hint'));
}
