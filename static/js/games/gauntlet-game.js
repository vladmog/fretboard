import { cleanGauntletName, sanitizeGauntletSequence, saveGauntletRoutine, loadGauntletRoutine } from './gauntlet-library.js';
import { enterGameConfiguration } from './settings-context.js';
import { createSettingsStore } from './storage.js';
import { observeRounds } from './round-observer.js';
import { setRoundRoute } from './round-routing.js';
import { setAwaitingAdvance } from './session.js';
import * as Voice from './voice.js';

const durationText = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2,'0')}`;
const el = (tag, text = '', className = '') => {
    const node = document.createElement(tag); node.textContent = text; node.className = className; return node;
};
const button = (text, action) => { const node=el('button',text); node.type='button'; node.addEventListener('click',action); return node; };

export function createGauntletGame(games, getNames, clock = () => performance.now()) {
    const ids = Object.keys(games);
    const defaults = [
        {game:'interval-training', seconds:60},
        {game:'note-in-box', seconds:60},
        {game:'note-id', seconds:60}
    ].filter(row => ids.includes(row.game));
    const store = createSettingsStore('fretboard-gauntlet-settings', {sequence:defaults, lastReport:[], name:'', routineId:'', routines:[], lastReportName:''}, settings => {
        const fretboardDefaults=games['fretboard-drills']?.configuration?.get()||{};
        const degreeDefaults=games['scale-degree-counting']?.configuration?.get()||{};
        settings.sequence=sanitizeGauntletSequence(Array.isArray(settings.sequence)?settings.sequence:defaults,ids,fretboardDefaults,degreeDefaults);
        settings.name=cleanGauntletName(settings.name);
        settings.routines=(Array.isArray(settings.routines)?settings.routines:[]).filter(item=>item && typeof item.id==='string').map(item=>({id:item.id,name:cleanGauntletName(item.name)||'Untitled gauntlet',sequence:sanitizeGauntletSequence(item.sequence,ids,fretboardDefaults,degreeDefaults)}));
        if (!Array.isArray(settings.lastReport)) settings.lastReport=[];
    });
    store.load();
    let current=null, plan=[], rows=[], index=-1, timer=null, status=null, remaining=null, active=false, lastTick=0;
    let runName="Gauntlet", testing=false;
    let settingsOpen=false, restoreConfiguration=null, closeEditor=null;
    const row = () => rows[index];
    const content = () => document.getElementById('game-content');
    function stopChild() {
        observeRounds(null); setRoundRoute(null); current?.cleanup?.(); current=null;
        restoreConfiguration?.(); restoreConfiguration=null;
        setAwaitingAdvance(false); Voice.cancel();
    }
    function cleanup() {
        closeEditor?.(); closeEditor=null;
        active=false; clearInterval(timer); timer=null; stopChild(); status?.remove(); status=null;
        document.removeEventListener('visibilitychange', visibility);
        document.removeEventListener('practice-background-change',visibility);
        document.removeEventListener('practice-background-tick',tick);
        modalObserver?.disconnect();
    }
    function saveReport() { store.settings.lastReport=rows.map(item=>({...item})); store.settings.lastReportName=runName; store.save(); }
    function finish() {
        cleanup();
        if(testing){testing=false;renderTitlePage();return;}
        saveReport(); renderReport(rows,runName);
    }
    function hiddenPause() { return document.hidden && document.documentElement?.dataset.backgroundPractice!=='active'; }
    function tick() {
        if (!active) return;
        const now=clock();
        const elapsed=Math.max(0,(now-lastTick)/1000); lastTick=now;
        if (!hiddenPause() && !settingsOpen) row().played=Math.min(testing?Infinity:row().seconds,row().played+(document.hidden?Math.min(2,elapsed):elapsed));
        if (remaining) remaining.textContent=`${hiddenPause() || settingsOpen ? 'Paused · ' : ''}${testing ? `Untimed · ${durationText(row().played)}` : durationText(Math.ceil(row().seconds-row().played))}`;
        if (!testing && row().played>=row().seconds) nextSegment();
    }
    function visibility() { lastTick=clock(); }
    // Opening settings pauses the clock instead of consuming practice time.
    const modalObserver = typeof MutationObserver === 'function' ? new MutationObserver(() => {
        const modal=document.getElementById('game-settings-modal');
        settingsOpen=!!modal && getComputedStyle(modal).display!=='none'; lastTick=clock();
    }) : null;
    function nextSegment() {
        stopChild(); index++;
        if (index>=plan.length) { finish(); return; }
        const item=plan[index];
        rows.push({...item,played:0,presented:0,answered:0,correct:0,unavailable:false});
        current=games[item.game];
        restoreConfiguration=enterGameConfiguration(current,item.settings);
        observeRounds(event => {
            if (!active || hiddenPause() || settingsOpen || (!testing && row().played+(clock()-lastTick)/1000>=row().seconds)) return;
            if (event.type==='presented') row().presented++;
            else { row().answered++; if(event.correct) row().correct++; }
        });
        lastTick=clock();
        const started=current.startRound();
        if (started===false || row().presented===0) { row().unavailable=true; nextSegment(); return; }
        status.replaceChildren(el('span',`${testing?'Test':`${index+1}/${plan.length}`} · ${item.name || getNames()[item.game]}`));
        remaining=el('strong',testing?'Untimed · 0:00':durationText(item.seconds));
        status.append(remaining,button(testing?'Back to editor':'End',()=>{tick(); if(active) finish();}));
    }
    function start(testStep) {
        cleanup(); testing=!!testStep&&ids.includes(testStep.game);store.load(); plan=JSON.parse(JSON.stringify(testing?[testStep]:store.settings.sequence)); rows=[]; index=-1;
        const openModal=document.getElementById('game-settings-modal');if(openModal)openModal.style.display='none';
        if (!plan.length) { renderTitlePage(); return; }
        runName=store.settings.name || 'Gauntlet';
        active=true; settingsOpen=false;
        status=el('div','','gauntlet-status');
        document.getElementById('games-panel').append(status);
        document.addEventListener('visibilitychange',visibility);
        document.addEventListener('practice-background-change',visibility);
        document.addEventListener('practice-background-tick',tick);
        const modal=document.getElementById('game-settings-modal');
        if(modal) modalObserver?.observe(modal,{attributes:true,attributeFilter:['style','class']});
        nextSegment();
        if(active) timer=setInterval(tick,200);
    }
    function renderReport(report,name=store.settings.lastReportName) {
        const root=el('div','','gauntlet-page');
        root.append(el('h1',`${name || 'Gauntlet'} · results`));
        const presented=report.reduce((sum,item)=>sum+item.presented,0);
        const correct=report.reduce((sum,item)=>sum+item.correct,0);
        root.append(el('p',`${correct} correct out of ${presented} questions presented`));
        root.append(el('p','Correct means without a mistake, using each game’s scoring. Unanswered questions at the time limit remain in the total.'));
        const table=el('table'); const header=el('tr');
        for(const label of ['Game','Time played','Presented','Answered','Correct']) header.append(el('th',label));
        const head=el('thead');head.append(header);table.append(head);const body=el('tbody');
        for(const item of report) {
            const tr=el('tr');
            for(const value of [item.name ? `${item.name} · ${getNames()[item.game] || item.game}` : getNames()[item.game] || item.game,item.unavailable?'Unavailable':durationText(item.played),item.presented,item.answered,`${item.correct} / ${item.presented}`]) tr.append(el('td',String(value)));
            body.append(tr);
        }
        table.append(body); const wrap=el('div','','gauntlet-table');wrap.append(table);root.append(wrap);
        root.append(button('Play again',start),button('Edit sequence',renderTitlePage));
        content().replaceChildren(root);
    }
    function configureEntry(item, i) {
        if (active) return;
        closeEditor?.();
        const game=games[item.game];
        game.cleanup?.();
        if (!item.settings && game.configuration) {
            item.settings=game.configuration.get(); store.save();
        }
        const restore=enterGameConfiguration(game,item.settings,value=>{item.settings=value;store.save();});
        const dialog=el('dialog','','gauntlet-configuration');
        const heading=el('h2',`${i+1}. ${item.name || getNames()[item.game]}`);
        const body=el('div');
        const finish=()=>{
            closeEditor?.();
            if(!active) {
                renderTitlePage();
                const modal=document.getElementById('game-settings-modal');
                if(modal && getComputedStyle(modal).display!=='none') renderSettings(document.getElementById('game-settings-body'));
            }
        };
        closeEditor=()=>{closeEditor=null;game.cleanup?.();restore();dialog.remove();};
        dialog.append(heading,button('Done',finish),body);
        dialog.addEventListener('cancel',event=>{event.preventDefault();finish();});
        document.body.append(dialog);
        game.renderSettings(body);
        dialog.showModal();
    }
    function routineEditor(host) {
        const area=el('div','','gauntlet-routine');host.append(area);
        const refresh=()=>{ area.replaceChildren(); draw(); };
        const saveRoutine=asNew=>{
            for(const step of store.settings.sequence) {
                if(!step.settings && games[step.game].configuration) step.settings=games[step.game].configuration.get();
            }
            saveGauntletRoutine(store.settings,asNew);store.save();refresh();
            area.append(el('p',asNew?'Saved a separate routine.':'Routine saved.'));
        };
        const redrawScreen=()=>{
            renderTitlePage();
            const modal=document.getElementById('game-settings-modal');
            if(modal && getComputedStyle(modal).display!=='none') renderSettings(document.getElementById('game-settings-body'));
        };
        function draw() {
            const label=el('label','Gauntlet name');
            const name=el('input');name.type='text';name.maxLength=80;name.value=store.settings.name;name.placeholder='e.g. Morning practice';
            name.setAttribute('aria-label','Gauntlet name');
            name.addEventListener('input',()=>{store.settings.name=name.value.slice(0,80);store.save();});label.append(name);area.append(label);
            const actions=el('div');
            actions.append(button('Save routine',()=>saveRoutine(false)),
                button('Save as new',()=>saveRoutine(true)),
                button('New routine',()=>{store.settings.routineId='';store.settings.name='';store.settings.sequence=[];store.save();redrawScreen();}));
            area.append(actions);
            if(store.settings.routines.length) {
                const saved=el('select');saved.setAttribute('aria-label','Saved gauntlets');
                for(const routine of store.settings.routines){const option=el('option',routine.name);option.value=routine.id;saved.append(option);}
                if(store.settings.routineId) saved.value=store.settings.routineId;
                area.append(saved,button('Load routine',()=>{if(loadGauntletRoutine(store.settings,saved.value)){store.save();redrawScreen();}}));
            }
            area.append(el('p','Your draft is kept automatically. Save routine updates the selected saved routine; Save as new keeps a separate copy.'));
        }
        draw();
    }
    function editor(host) {
        if(!active) routineEditor(host);
        const list=el('div','','gauntlet-list');host.append(list);
        function redraw() {
            list.replaceChildren();
            store.settings.sequence.forEach((item,i)=>{
                const group=el('div','','gauntlet-entry');
                group.append(el('span',String(i+1)));
                const stepName=el('input');stepName.type='text';stepName.maxLength=80;stepName.value=item.name || '';stepName.placeholder='Step name (optional)';stepName.className='gauntlet-step-name';
                stepName.setAttribute('aria-label',`Name for step ${i+1}`);
                stepName.addEventListener('input',()=>{item.name=stepName.value.slice(0,80);store.save();});
                group.append(stepName);
                const select=el('select');select.setAttribute('aria-label',`Game ${i+1}`);
                for(const id of ids) { const option=el('option',getNames()[id]);option.value=id;select.append(option); }
                select.value=item.game;select.addEventListener('change',()=>{item.game=select.value;delete item.settings;store.save();});
                const minutes=el('input');minutes.type='number';minutes.min='0.1';minutes.max='60';minutes.step='0.1';minutes.value=String(item.seconds/60);
                minutes.setAttribute('aria-label',`Minutes for game ${i+1}`);
                minutes.addEventListener('change',()=>{item.seconds=Math.max(6,Math.min(3600,Math.round((Number(minutes.value)||1)*60)));minutes.value=String(item.seconds/60);store.save();});
                const label=el('label','Minutes');label.append(minutes);
                const move=delta=>{const next=i+delta;[store.settings.sequence[i],store.settings.sequence[next]]=[store.settings.sequence[next],store.settings.sequence[i]];store.save();redraw();};
                const up=button('↑',()=>move(-1));up.disabled=i===0;up.setAttribute('aria-label',`Move game ${i+1} up`);
                const down=button('↓',()=>move(1));down.disabled=i===store.settings.sequence.length-1;down.setAttribute('aria-label',`Move game ${i+1} down`);
                const configure=button('Settings',()=>configureEntry(item,i));configure.disabled=active;configure.setAttribute('aria-label',`Settings for game ${i+1}`);
                const test=button('Test',()=>start(item));test.disabled=active;test.setAttribute('aria-label',`Test game ${i+1}`);
                group.append(select,label,configure,test,up,down,button('Remove',()=>{store.settings.sequence.splice(i,1);store.save();redraw();}));list.append(group);
            });
        }
        redraw();
        host.append(button('Add game',()=>{if(store.settings.sequence.length>=30)return;store.settings.sequence.push({game:ids[0],seconds:60});store.save();redraw();}));
    }
    function renderTitlePage() {
        cleanup();store.load();
        const root=el('div','','gauntlet-page');root.append(el('h1','Gauntlet'),el('p','Choose the order and minutes for each game. Use Test to practice one step without a time limit until you return to the editor. Each entry has its own Settings button; repeated games can use different configurations. The timer switches games automatically and pauses while game settings are open or the app is hidden without locked-screen practice.'));
        root.append(button('Start gauntlet',start));editor(root);
        if(store.settings.lastReport.length) root.append(button('Last results',()=>renderReport(store.settings.lastReport)));
        content().replaceChildren(root);
    }
    function renderSettings(body) {
        body.replaceChildren(el('p','Sequence changes apply to the next gauntlet. Use each entry’s Settings button before starting. Entry settings are independent of the normal game settings.'));
        editor(body);
    }
    return {renderTitlePage,renderSettings,cleanup,advance:()=>current?.advance?.(),
        handleNoteKey:(...args)=>current?.handleNoteKey?.(...args),repeatQuestion:()=>current?.repeatQuestion?.(),pauseVoice:()=>current?.pauseVoice?.(),
        handleInstrument:event=>current?.handleInstrument ? current.handleInstrument(event) : event.type==='note' ? current?.handleNoteKey?.(event.midi%12) : undefined,
        advanceInstrument:()=>current?.advanceInstrument?.()===true};
}
