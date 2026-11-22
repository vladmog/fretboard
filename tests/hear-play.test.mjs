import {circleAngle} from '../static/js/games/circle-layout.js';
import {sanitizeInversionSettings} from '../static/js/core/fretboard-inversions.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {hearPlayCandidates} from '../static/js/core/hear-play-target.js';
import {notePositions} from '../static/js/core/nearest-note.js';
import {instrumentConfig} from '../static/js/core/voice-leading.js';
import {getNoteName,getNoteIndex} from '../static/js/core/music-theory.js';
import {sanitizeDrillDistance} from '../static/js/core/fretboard-drill-distance.js';
for(const instrument of ['guitar','bass'])test(`nearby audible targets on ${instrument} obey both bounds and never repeat the reference pitch`,()=>{
 for(const ref of notePositions(instrument))for(const strings of [0,1,3]){
  const targets=hearPlayCandidates(instrument,ref,1,strings);assert.ok(targets.length);
  assert.ok(targets.every(p=>p.midi!==ref.midi&&Math.abs(p.fret-ref.fret)<=1&&Math.abs(p.string-ref.string)<=strings));
 }
});
test('Hear It chains targets and accepts exact audio, fret taps and circle pitches',()=>{
 let markers=[],tap,played,awaiting=false,playCount=0,grades=[];
 class E{constructor(){this.children=[];this.style={removeProperty(){}};this.dataset={};this.classList={contains:()=>false};this.clientWidth=500;}append(...x){this.children.push(...x);}replaceChildren(...x){this.children=x;}querySelector(){return null;}setAttribute(){}addEventListener(type,fn){this[type]=fn;}}
 const root=new E(),context=vm.createContext({circleAngle,renderCircleLayoutSetting:()=>{},sanitizeInversionSettings,createFretboardInversions:()=>({cleanup(){}}),routeNextRound:()=>false,hearPlayCandidates,sanitizeDrillDistance,attachCircleDrag:()=>()=>{},notePositions,instrumentConfig,getNoteName,Math,ResizeObserver:class{observe(){}disconnect(){}},document:{createElement:()=>new E(),getElementById:()=>root},createSettingsStore:(_,defaults)=>({configuration:{key:"test"},settings:defaults,load(){},save(){}}),beginPracticeQuestion:()=>correct=>grades.push(correct),gameState:{soundEnabled:false},Sound:{playNote:(name,octave)=>{playCount++;played=12*(octave+1)+getNoteIndex(name);}},setAwaitingAdvance:v=>awaiting=v,attachRegionLayout:(_,host,draw)=>{draw(false);return ()=>{};},createFretboard:()=>({clearMarkers(){markers=[];},setMarker(string,fret,style){markers.push({string,fret,style});},onFretClick(fn){tap=fn;}})});
 const source=readFileSync(new URL('../static/js/games/fretboard-drills.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace('export function','function').replace('export default','globalThis.original =');vm.runInContext(source,context);
 const game=context.createFretboardDrills(true);game.configure({instrument:'bass'});game.startRound();
 assert.equal(markers.length,1);const firstSound=played;
 const ref=notePositions('bass').find(p=>p.string===markers[0].string&&p.fret===markers[0].fret);
 assert.equal(game.handleInstrument({type:'note',midi:ref.midi}),'Target replayed');
 assert.equal(playCount,2);assert.equal(played,firstSound);assert.equal(awaiting,false);assert.deepEqual(grades,[]);
 game.handleInstrument({type:'note',midi:ref.midi+24});assert.equal(playCount,2);assert.deepEqual(grades,[false]);
 game.handleInstrument({type:'note',midi:firstSound+12});assert.equal(awaiting,false);
 game.handleInstrument({type:'note',midi:firstSound});assert.equal(awaiting,true);const solvedPosition=markers.at(-1);
 game.advance();assert.equal(awaiting,false);assert.deepEqual([markers[0].string,markers[0].fret],[solvedPosition.string,solvedPosition.fret]);
 const target=notePositions('bass').find(p=>p.midi===played);tap(target.string,target.fret);assert.equal(awaiting,true);
 game.advance();game.handleNoteKey(played%12,'ignored spelling');assert.equal(awaiting,true);
});
