import {intervalCycle} from '../static/js/core/interval-counting.js';
import {getNoteName} from '../static/js/core/music-theory.js';
import {circleAngle} from '../static/js/games/circle-layout.js';
import {degreePatternQuestions,sanitizeDegreeSettings} from '../static/js/core/degree-patterns.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {getNoteIndex} from '../static/js/core/music-theory.js';
import {DEGREE_LETTERS,degreeQuestions} from '../static/js/core/degree-counting.js';
test('degree questions announce root then degree, repeat, obey voice off, and cancel on exit',()=>{
 let spoken=[],enabled=true,cancelled=0;
 class E{constructor(){this.children=[];this.style={};this.dataset={};}append(...c){this.children.push(...c);}replaceChildren(...c){this.children=c;}setAttribute(){}addEventListener(k,f){this[k]=f;}querySelector(){return this.children.find(c=>c.className==='degree-counting-prompt');}}
 const root=new E();
 const c=vm.createContext({circleAngle,renderCircleLayoutSetting:()=>{},degreePatternQuestions,sanitizeDegreeSettings,createIntervalVoice:options=>({enabled:false,mount(){},stop(){},announce(){c.Voice.speak(options.question());},answer(pitch,action){action();}}),getNoteIndex,routeNextRound:()=>false,DEGREE_LETTERS,degreeQuestions,Math,createSettingsStore:(_,settings)=>({settings,load(){},save(){},configuration:{key:"test",set(){}}}),beginPracticeQuestion:()=>()=>{},gameState:{soundEnabled:false},setAwaitingAdvance(){},Sound:{},getIntervalColor(){},document:{createElement:()=>new E(),getElementById:()=>root},Voice:{cancel(){cancelled++;},spokenNote:n=>n,spokenName:n=>n,speak:t=>{if(enabled)spoken.push(t);}}});
 const source=readFileSync(new URL('../static/js/games/counting-game.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace('export function','function')+'\nglobalThis.game=createCountingGame();';vm.runInContext(source,c);
 c.game.renderTitlePage();root.children[0].children.at(-1).click();
 assert.equal(spoken.length,1);assert.match(spoken[0],/^[a-g]\n\n[2-7]$/);
 const prompt=root.children[0].children[1].querySelector();prompt.click();assert.equal(spoken[1],spoken[0]);
 c.game.repeatQuestion();assert.equal(spoken.length,3);
 enabled=false;c.game.repeatQuestion();assert.equal(spoken.length,3);
 const before=cancelled;c.game.cleanup();assert.ok(cancelled>before);enabled=true;c.game.repeatQuestion();assert.equal(spoken.length,3);
});

test('degree counting wires spoken answers, preserves listening across rounds, and stops on exit',()=>{
 let options,spoken=[],stops=0,awaiting=false;
 const grades=[];
 class E{constructor(){this.children=[];this.style={};this.dataset={};}append(...c){this.children.push(...c);}replaceChildren(...c){this.children=c;}setAttribute(){}addEventListener(k,f){this[k]=f;}querySelector(){return this.children.find(c=>c.className==='degree-counting-prompt');}}
 const root=new E();
 const controller={enabled:true,mount(){},stop(){stops++;this.enabled=false;},announce(){spoken.push(options.question());},answer(pitch,action){action();}};
 const c=vm.createContext({circleAngle,renderCircleLayoutSetting:()=>{},degreePatternQuestions,sanitizeDegreeSettings,createIntervalVoice:o=>(options=o,controller),getNoteIndex,routeNextRound:()=>false,DEGREE_LETTERS,degreeQuestions,Math,createSettingsStore:(_,settings)=>({settings,load(){},save(){},configuration:{key:"test",set(){}}}),beginPracticeQuestion:()=>correct=>grades.push(correct),gameState:{soundEnabled:false},setAwaitingAdvance:v=>awaiting=v,Sound:{},getIntervalColor(){},document:{createElement:()=>new E(),getElementById:()=>root},Voice:{cancel(){},spokenNote:n=>n,spokenName:n=>n}});
 const source=readFileSync(new URL('../static/js/games/counting-game.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace('export function','function')+'\nglobalThis.game=createCountingGame();';vm.runInContext(source,c);
 c.game.startRound();assert.equal(spoken.length,1);assert.equal(stops,0);
 let expected=options.getState().scaleNotes[0];
 options.submit((expected+1)%12);assert.equal(grades.at(-1),false);assert.equal(awaiting,false);
 options.submit(expected);assert.equal(grades.at(-1),true);assert.equal(awaiting,true);assert.equal(options.getState().answered,true);
 options.next();assert.equal(awaiting,false);assert.equal(controller.enabled,true);assert.equal(stops,0);assert.equal(spoken.length,2);
 c.game.repeatQuestion();assert.equal(spoken.length,3);
 c.game.cleanup();assert.equal(stops,1);const before=grades.length;options.submit(expected);assert.equal(grades.length,before);
});

test('pattern highlights accumulate for taps and spoken batches and reset on the next round',()=>{
 for(const viaVoice of [false,true]){
  let options;
  class E{constructor(){this.children=[];this.style={};this.dataset={};this.classList={add(){}};}append(...c){this.children.push(...c);}replaceChildren(...c){this.children=c;}setAttribute(){}addEventListener(k,f){this[k]=f;}querySelector(){return this.children.find(c=>c.className==='degree-counting-prompt');}}
  const root=new E();
  const c=vm.createContext({circleAngle,renderCircleLayoutSetting:()=>{},degreePatternQuestions:()=>[{id:'c1351',root:'C',degrees:[1,3,5,1],answers:['C','E','G','C']}],sanitizeDegreeSettings,createIntervalVoice:o=>(options=o,{enabled:viaVoice,mount(){},stop(){},announce(){},answer(pitch,action){action();}}),getNoteIndex,routeNextRound:()=>false,DEGREE_LETTERS,Math,createSettingsStore:(_,settings)=>({settings,load(){settings.mode='patterns';},save(){},configuration:{key:'test',set(){}}}),beginPracticeQuestion:()=>()=>{},gameState:{soundEnabled:false},setAwaitingAdvance(){},Sound:{},getIntervalColor(){},document:{createElement:()=>new E(),getElementById:()=>root},Voice:{cancel(){},spokenNote:n=>n,spokenName:n=>n}});
  const source=readFileSync(new URL('../static/js/games/counting-game.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace('export function','function')+'\nglobalThis.game=createCountingGame();';vm.runInContext(source,c);
  const circle=()=>root.children[0].children[1];
  const greens=()=>circle().children.filter(n=>n.style.background==='#32CD32').map(n=>n.textContent).sort();
  const submit=pitch=>viaVoice?options.submit(pitch):circle().children.find(n=>n.textContent===({0:'C',2:'D',4:'E',7:'G'})[pitch]).click();
  c.game.startRound();assert.deepEqual(greens(),[]);
  submit(0);assert.deepEqual(greens(),['C']);
  submit(2);assert.deepEqual(greens(),['C']); // Wrong attempts don't erase accepted notes.
  submit(4);assert.deepEqual(greens(),['C','E']);
  submit(7);assert.deepEqual(greens(),['C','E','G']);
  submit(0);assert.equal(options.getState().answered,true);assert.deepEqual(greens(),['C','E','G']);
  options.next();assert.deepEqual(greens(),[]);
  c.game.cleanup();
 }
});

test('interval cycle accepts tap and voice steps and completes only on return to its root',()=>{
 for(const viaVoice of [false,true]){
  let options;
  class E{constructor(){this.children=[];this.style={};this.dataset={};this.classList={add(){}};}append(...c){this.children.push(...c);}replaceChildren(...c){this.children=c;}setAttribute(){}addEventListener(k,f){this[k]=f;}querySelector(){return this.children.find(c=>c.className==='degree-counting-prompt');}}
  const root=new E();
  const c=vm.createContext({circleAngle,renderCircleLayoutSetting:()=>{},intervalCycle,getNoteName,intervalData:JSON.parse(readFileSync(new URL('../static/data/interval-counting.json',import.meta.url))),degreePatternQuestions:()=>[{id:'c1351',root:'C',degrees:[1,3,5,1],answers:['C','E','G','C']}],sanitizeDegreeSettings,createIntervalVoice:o=>(options=o,{enabled:viaVoice,mount(){},stop(){},announce(){},answer(pitch,action){action();}}),getNoteIndex,routeNextRound:()=>false,DEGREE_LETTERS,Math:{random:()=>2/132,floor:Math.floor,cos:Math.cos,sin:Math.sin},createSettingsStore:(_,settings)=>({settings,load(){},save(){},configuration:{key:'test',set(){}}}),beginPracticeQuestion:()=>()=>{},gameState:{soundEnabled:false},setAwaitingAdvance(){},Sound:{},getIntervalColor(){},document:{createElement:()=>new E(),getElementById:()=>root},Voice:{cancel(){},spokenNote:n=>n,spokenName:n=>n}});
  const source=readFileSync(new URL('../static/js/games/counting-game.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace('export function','function')+'\nglobalThis.game=createCountingGame(true);';vm.runInContext(source,c);
  const circle=()=>root.children[0].children[1];
  const greens=()=>circle().children.filter(n=>n.style.background==='#32CD32').map(n=>n.textContent).sort();
  const submit=pitch=>viaVoice?options.submit(pitch):circle().children.find(n=>n.textContent===getNoteName(pitch)).click();
  c.game.startRound();assert.deepEqual(greens(),[]);
  submit(3);assert.equal(options.getState().currentDegreeIndex,1);
  submit(2);assert.equal(options.getState().currentDegreeIndex,1);
  submit(6);assert.equal(options.getState().answered,false);
  submit(9);assert.equal(options.getState().answered,false);
  submit(0);assert.equal(options.getState().answered,true);
  options.next();assert.deepEqual(greens(),[]);
  c.game.cleanup();
 }
});
