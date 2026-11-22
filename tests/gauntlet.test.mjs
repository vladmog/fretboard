import {cleanGauntletName,sanitizeGauntletSequence,saveGauntletRoutine,loadGauntletRoutine} from '../static/js/games/gauntlet-library.js';
import {readGameSettings,writeGameSettings,enterGameConfiguration} from '../static/js/games/settings-context.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {observeRounds,beginObservedRound,scoreObservedRound} from '../static/js/games/round-observer.js';

class Element {
    constructor(tag='div',text=''){this.tag=tag;this.textContent=text;this.children=[];this.events={};this.style={};}
    append(...items){this.children.push(...items);}
    replaceChildren(...items){this.children=items;}
    addEventListener(name,fn){this.events[name]=fn;}
    setAttribute(){}
    remove(){this.removed=true;}
}
function setup(sequence) {
    let now=0,interval=null;
    const data=new Map([['fretboard-gauntlet-settings',JSON.stringify({sequence})]]);
    const content=new Element(),panel=new Element(),listeners={};
    const doc={hidden:false,createElement:tag=>new Element(tag),getElementById:id=>id==='game-content'?content:id==='games-panel'?panel:null,
        addEventListener:(type,fn)=>listeners[type]=fn,removeEventListener:type=>delete listeners[type]};
    const starts=[],stops=[],inputs=[];
    const games=Object.fromEntries(['a','b'].map(id=>[id,{startRound(){starts.push(id);beginObservedRound();},cleanup(){stops.push(id);},advance(){beginObservedRound();},handleNoteKey(note){inputs.push(note);scoreObservedRound(note===0);}}]));
    const context=vm.createContext({cleanGauntletName,sanitizeGauntletSequence,saveGauntletRoutine,loadGauntletRoutine,readGameSettings:k=>data.get(k),writeGameSettings:(k,v)=>data.set(k,v),enterGameConfiguration,document:doc,observeRounds,setRoundRoute(){},setAwaitingAdvance(){},Voice:{cancel(){}},performance:{now:()=>now},
        setInterval:fn=>(interval=fn,1),clearInterval:()=>interval=null,localStorage:{getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)},console});
    const storage=readFileSync(new URL('../static/js/games/storage.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replaceAll('export function','function');
    const source=readFileSync(new URL('../static/js/games/gauntlet-game.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace('export function','function');
    vm.runInContext(storage+'\n'+source,context);
    const game=context.createGauntletGame(games,()=>({a:'A',b:'B'}),()=>now);
    const find=(node,text)=>node.children.flatMap(child=>typeof child==='object'?[child,...find(child,text)]:[]).filter(child=>child.textContent===text);
    return {game,games,doc,starts,stops,inputs,content,panel,data,find,advance(ms){now+=ms;interval?.();},visibility(hidden){doc.hidden=hidden;listeners.visibilitychange?.();},start(){game.renderTitlePage();find(content,'Start gauntlet')[0].events.click();},report(){return JSON.parse(data.get('fretboard-gauntlet-settings')).lastReport;}};
}
test('timed sequence preserves order, repeats and exact per-segment scoring',()=>{
    const app=setup([{game:'b',seconds:6},{game:'a',seconds:12},{game:'b',seconds:6}]);app.start();
    assert.deepEqual(app.starts,['b']);app.game.handleNoteKey(0);app.game.handleNoteKey(0);
    app.game.advance();app.game.handleNoteKey(1);app.game.handleNoteKey(0);
    app.game.advance(); // Unanswered question at the boundary still counts.
    app.advance(6100);assert.deepEqual(app.starts,['b','a']);
    app.game.handleInstrument({type:'note',midi:60});app.advance(12000);assert.deepEqual(app.starts,['b','a','b']);
    app.advance(6000);
    assert.deepEqual(app.report().map(r=>[r.game,r.played,r.presented,r.answered,r.correct]),[['b',6,3,2,1],['a',12,1,1,1],['b',6,1,0,0]]);
    assert.equal(app.find(app.content,'Gauntlet · results').length,1);
    app.advance(99999);assert.equal(app.starts.length,3);
});
test('background time does not consume a segment and leaving cancels transitions',()=>{
    const app=setup([{game:'a',seconds:6},{game:'b',seconds:6}]);app.start();app.advance(2000);
    app.visibility(true);app.advance(60000);app.visibility(false);app.advance(3000);assert.equal(app.starts.length,1);
    app.advance(1000);assert.equal(app.starts.length,2);app.game.cleanup();app.advance(60000);assert.equal(app.starts.length,2);
});
test('editor reorders, adds and removes entries and persists them',()=>{
    const app=setup([{game:'a',seconds:6},{game:'b',seconds:12}]);app.game.renderTitlePage();
    app.find(app.content,'↓')[0].events.click();app.find(app.content,'Add game')[0].events.click();
    app.find(app.content,'Remove')[1].events.click();app.start();assert.equal(app.starts[0],'b');app.game.cleanup();
});
test('round observer rejects duplicate scores and stale callbacks',()=>{
    const events=[];observeRounds(event=>events.push(event));const old=beginObservedRound();old(false);old(true);
    assert.deepEqual(events,[{type:'presented'},{type:'answered',correct:false}]);
    observeRounds(()=>{});old(true);observeRounds(null);assert.equal(events.length,2);
});

test('repeated games receive independent configurations and restore normal settings',()=>{
    const app=setup([{game:'a',seconds:6,settings:{mode:'one'}},{game:'a',seconds:6,settings:{mode:'two'}}]);
    let settings={mode:'normal'};const modes=[];
    app.games.a.configuration={key:'test-settings',get:()=>settings,set:value=>settings=value};
    app.games.a.startRound=()=>{modes.push(settings.mode);beginObservedRound();};
    app.start();assert.deepEqual(modes,['one']);app.advance(6000);assert.deepEqual(modes,['one','two']);
    app.advance(6000);assert.deepEqual(settings,{mode:'normal'});
    app.start();app.game.cleanup();assert.deepEqual(settings,{mode:'normal'});
});
test('opt-in background practice keeps timing and scoring, then pauses when stopped',()=>{
 const app=setup([{game:'a',seconds:6},{game:'b',seconds:6}]);
 app.doc.documentElement={dataset:{backgroundPractice:'active'}};app.start();app.visibility(true);
 app.advance(1000);app.game.handleNoteKey(0);app.advance(1000);
 app.doc.documentElement.dataset.backgroundPractice='';app.advance(60000);assert.equal(app.starts.length,1);
 app.doc.documentElement.dataset.backgroundPractice='active';
 for(let i=0;i<4;i++)app.advance(1000);
 assert.equal(app.starts.length,2);
 for(let i=0;i<6;i++)app.advance(1000);
 assert.equal(app.report()[0].correct,1);assert.equal(app.report()[0].played,6);
});

test('Test runs only the selected step with its settings and returns without replacing results',()=>{
 const app=setup([{game:'a',seconds:6,settings:{mode:'first'}},{game:'b',seconds:6,settings:{mode:'second'}}]);
 let settings={mode:'normal'};const modes=[];
 app.games.b.configuration={key:'test-step-settings',get:()=>settings,set:value=>settings=value};
 app.games.b.startRound=()=>{app.starts.push('b');modes.push(settings.mode);beginObservedRound();};
 const saved=JSON.parse(app.data.get('fretboard-gauntlet-settings'));saved.lastReport=[{game:'a',correct:3}];app.data.set('fretboard-gauntlet-settings',JSON.stringify(saved));
 app.game.renderTitlePage();const before=JSON.parse(app.data.get('fretboard-gauntlet-settings')||'{}');
 app.find(app.content,'Test')[1].events.click();assert.deepEqual(app.starts,['b']);assert.deepEqual(modes,['second']);
 app.advance(3600000);assert.deepEqual(settings,{mode:'second'});assert.deepEqual(app.starts,['b']);
 app.game.handleNoteKey(0);app.game.advance();app.game.handleNoteKey(0);
 assert.equal(app.find(app.panel,'Untimed · 60:00').length,1);
 app.find(app.panel,'Back to editor').at(-1).events.click();
 assert.deepEqual(settings,{mode:'normal'});
 assert.equal(app.find(app.content,'Start gauntlet').length,1);assert.deepEqual(app.report(),before.lastReport||[]);
 assert.deepEqual(JSON.parse(app.data.get('fretboard-gauntlet-settings')).sequence,before.sequence);
 app.find(app.content,'Test')[1].events.click();app.find(app.panel,'Back to editor').at(-1).events.click();
 assert.deepEqual(settings,{mode:'normal'});assert.equal(app.find(app.content,'Start gauntlet').length,1);
});

test('Start gauntlet precedes the routine and step editors',()=>{
 const app=setup([{game:'a',seconds:6}]);app.game.renderTitlePage();
 const children=app.content.children[0].children;
 assert.ok(children.findIndex(e=>e.textContent==='Start gauntlet')<children.findIndex(e=>e.className==='gauntlet-list'));
});
