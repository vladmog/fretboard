import AppKit
import WebKit

// Launch with --smoke-test to verify the packaged ES-module graph in real WebKit.
// No audio input is started. Results go to macos/build/smoke.json.
func runSmokeTest(_ host: WebHost, window: NSWindow) {
    let script = #"""
    (async () => {
        const earlyErrors=[]; addEventListener('error',e=>earlyErrors.push(e.message));
        const {Games}=await import('./static/js/games/framework.js');
        const mode=document.getElementById('mode-select');
        mode.value='scale'; mode.dispatchEvent(new Event('change',{bubbles:true}));
        const emit=detail=>document.dispatchEvent(new CustomEvent('fretboard-instrument',{detail}));
        const highlighted=()=>[...document.querySelectorAll('#fretboard-panel .played-note-marker')].map(m=>[Number(m.dataset.string),Number(m.dataset.fret)]);
        const baseMarkers=document.querySelectorAll('#fretboard-panel .marker-layer .marker').length;
        emit({type:'preview',midi:43,instrument:'bass'});
        if(JSON.stringify(highlighted())!==JSON.stringify([[4,15],[3,10],[2,5],[1,0]]))throw new Error('Exact-octave live bass highlights missing');
        const ring=document.querySelector('.played-note-rainbow');
        if(!getComputedStyle(ring).animationName.includes('played-note-rainbow'))throw new Error('Rainbow animation missing');
        if(ring.getAttribute('fill')!=='none'||document.querySelector('.played-note-layer text'))throw new Error('Played note must be border only');
        const firstRing=ring;
        emit({type:'preview',midi:43,instrument:'bass'});
        if(document.querySelector('.played-note-rainbow')!==firstRing)throw new Error('Sustained pitch restarts animation');
        emit({type:'preview',midi:55,instrument:'bass'});
        if(JSON.stringify(highlighted())!==JSON.stringify([[1,12]]))throw new Error('Different octave matches wrong positions');
        emit({type:'preview-clear'});
        if(highlighted().length||document.querySelectorAll('#fretboard-panel .marker-layer .marker').length!==baseMarkers)throw new Error('Live markers alter scale markers');
        emit({type:'preview',midi:43,instrument:'bass'});
        await new Promise(resolve=>setTimeout(resolve,750));
        if(highlighted().length)throw new Error('Old live pitch does not expire');
        const {state}=await import('./static/js/app/state.js');
        for (const findMode of ['f.chord','f.scale']) {
            mode.value=findMode; mode.dispatchEvent(new Event('change',{bubbles:true}));
            emit({type:'clear'});
            emit({type:'preview',midi:36,instrument:'bass'});
            if(Object.keys(state.findMarkers).length) throw new Error('Preview adds unaccepted find note');
            emit({type:'note',midi:36,instrument:'bass'});
            if(!document.querySelector('.find-result-placeholder')?.textContent.includes('2+')) throw new Error('Ambiguous positions count as multiple notes');
            for(const midi of [40,43]) emit({type:'note',midi,instrument:'bass'});
            const count=Object.keys(state.findMarkers).length;
            emit({type:'note',midi:40,instrument:'bass'});
            if(Object.keys(state.findMarkers).length!==count) throw new Error('Repeated audio note toggles find input');
            if(!state.findResults.some(result=>result.root==='C' && (findMode==='f.chord' ? result.notes.join(',')==='C,E,G' : result.type==='major'))) throw new Error('Audio find misses C major in '+findMode);
            emit({type:'clear'});
            if(Object.keys(state.findMarkers).length) throw new Error('Audio clear leaves find input');
        }
        mode.value='games'; mode.dispatchEvent(new Event('change',{bubbles:true}));
        emit({type:'preview',midi:43,instrument:'bass'});
        if(highlighted().length)throw new Error('Live preview leaked into games: '+JSON.stringify({active:Games.getState().active,mode:mode.value,connected:mode.isConnected,earlyErrors}));
        const picker=document.getElementById('games-select');
        const {isAwaitingAdvance}=await import('./static/js/games/session.js');
        const errors=[];
        addEventListener('error',e=>errors.push(e.message));
        addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
        if (Games.getState().soundEnabled) document.getElementById('games-sound-btn').click();
        const {observeRounds}=await import('./static/js/games/round-observer.js');
        const {buildScale,getNoteIndex}=await import('./static/js/core/music-theory.js');
        const {ScaleChordBuilder}=await import('./static/js/games/interval-training.js');
        const scaleConfig={...ScaleChordBuilder.configuration.get(),gameMode:'chord-builder',enabledRoots:['C'],enabledScales:['major'],romanDegrees:false,showReferenceCross:true,freeReferenceCross:true,highlightScaleNotes:true};
        const solveScaleChord=async (wrongFirst=false,count=3) => {
            const heading=document.querySelector('#game-content .question-interval').textContent;
            const degree=Number(heading.split('·')[1].trim());
            if(!Number.isInteger(degree)||degree<1||degree>7)throw new Error('Missing scale degree prompt');
            const scale=buildScale('C','major').notes.map(getNoteIndex);
            const notes=Array.from({length:count},(_,i)=>i*2).map(offset=>36+scale[(degree-1+offset)%7]);
            if(wrongFirst){
                emit({type:'note',midi:notes[0]+1,instrument:'bass'});
                if(isAwaitingAdvance())throw new Error('Wrong scale chord note accepted');
                await new Promise(resolve=>setTimeout(resolve,450));
            }
            if(Games.handleInstrument({type:'note',midi:62,instrument:'bass'})!=='Question repeated.' || isAwaitingAdvance())throw new Error('Scale chord replay altered the round');
            for(const [i,midi] of notes.entries()){
                emit({type:'note',midi,instrument:'bass'});
                if(i<count-1 && isAwaitingAdvance())throw new Error('Scale chord completed before all three notes');
            }
            if(!isAwaitingAdvance())throw new Error('Scale chord did not accept instrument triad: '+JSON.stringify({heading,notes,settings:ScaleChordBuilder.configuration.get(),text:document.getElementById('game-content').textContent}));
            return {notes,wrongFirst};
        };
        {
        const {ScaleChordBuilder,IntervalTraining}=await import('./static/js/games/interval-training.js');
        const {buildScale,getNoteIndex}=await import('./static/js/core/music-theory.js');
        const mode=document.getElementById('mode-select');mode.value='games';mode.dispatchEvent(new Event('change',{bubbles:true}));
        const rows=[];
        for(const [id,game]of [['scale-chord-builder',ScaleChordBuilder],['interval-training',IntervalTraining]]){
         const saved=game.configuration.get();
         game.configuration.set({...saved,gameMode:'chord-builder',enabledRoots:['C'],enabledScales:['major'],enabledChords:['maj'],chordSize:3,romanDegrees:false});
         const picker=document.getElementById('games-select');picker.value=id;picker.dispatchEvent(new Event('change',{bubbles:true}));game.startRound();
         const notes=()=>{if(id==='interval-training')return [0,4,7];const degree=Number(document.querySelector('.question-interval').textContent.split('·')[1].trim());const scale=buildScale('C','major').notes.map(getNoteIndex);return [0,2,4].map(offset=>scale[(degree-1+offset)%7]);};
         for(let i=0;i<3;i++){
          for(const note of notes())game.handleNoteKey(note);
          const old=document.querySelector('#game-content .game-circle-container svg');
          if(!document.querySelector('.question-notes').textContent)throw Error(id+' did not show completed answer');
          game.advance();
          if(old.isConnected||old.childNodes.length)throw Error(id+' retained old circle');
          if(document.querySelector('.question-notes').textContent)throw Error(id+' retained old answer');
          if(document.querySelector('.interval-voice-controls small'))throw Error('Instructions still visible');
         }
         // A wrong-answer timer must not clear progress on a newer question.
         game.handleNoteKey((notes()[0]+1)%12);game.advance();game.handleNoteKey(notes()[0]);
         const partial=document.querySelector('.question-notes').textContent;
         await new Promise(r=>setTimeout(r,500));
         if(!partial||document.querySelector('.question-notes').textContent!==partial)throw Error(id+' stale feedback reset new progress');
         rows.push({id,rounds:3,oldSvgCleared:true,staleFeedbackBlocked:true,instructionsRemoved:true});
         game.cleanup();game.configuration.set(saved);
        }
        if(rows.length!==2)throw Error("Builder reset checks incomplete");

        }
        {
        const {default:game}=await import('./static/js/games/scale-degree-counting.js');
        const {DEGREE_LETTERS}=await import('./static/js/core/degree-counting.js');
        const {getNoteIndex}=await import('./static/js/core/music-theory.js');
        const {isAwaitingAdvance}=await import('./static/js/games/session.js');
        const oldDegreeSettings=localStorage.getItem('fretboard-degree-counting-settings');
        const oldDegreeGauntlet=localStorage.getItem('fretboard-gauntlet-settings');
        const mode=document.getElementById('mode-select');mode.value='games';mode.dispatchEvent(new Event('change',{bubbles:true}));
        const picker=document.getElementById('games-select');picker.value='scale-degree-counting';picker.dispatchEvent(new Event('change',{bubbles:true}));
        localStorage.setItem('fretboard-degree-counting-settings',JSON.stringify({mode:'patterns',patterns:['1-3-5-7'],showLabels:true}));game.startRound();
        const root=document.querySelector('.degree-pattern-root').textContent.split(' ')[1];
        const answers=[1,3,5,7].map(n=>DEGREE_LETTERS[(DEGREE_LETTERS.indexOf(root)+n-1)%7]);
        for(let i=0;i<answers.length;i++){
         document.querySelector(`.degree-counting-circle button[aria-label="${answers[i]}"]`).click();
         if(isAwaitingAdvance()!==(i===answers.length-1))throw Error('Wrong pattern completion timing');
        }
        if([...document.querySelectorAll('.degree-counting-answer')].map(e=>e.textContent).join('')!==answers.join(''))throw Error('Missing completed pattern');
        game.advance();if(document.querySelectorAll('.degree-counting-answer').length!==4||[...document.querySelectorAll('.degree-counting-answer')].some(e=>e.textContent!=='?'))throw Error('Pattern did not clear');
        const body=document.createElement('div');game.renderSettings(body);const select=body.querySelector('select[aria-label="Degree counting mode"]');if(select.value!=='patterns')throw Error('Mode not saved');
        const textarea=body.querySelector('textarea');textarea.value='1 4 5\n5 3 1';textarea.dispatchEvent(new Event('change'));if(game.configuration.get().customPatterns.length!==2)throw Error('Custom patterns not saved');
        localStorage.setItem('fretboard-gauntlet-settings',JSON.stringify({sequence:[{game:'scale-degree-counting',seconds:60}]}));
        picker.value='gauntlet';picker.dispatchEvent(new Event('change',{bubbles:true}));
        [...document.querySelectorAll('#game-content button')].find(b=>b.textContent==='Start gauntlet').click();
        if(document.querySelector('.degree-counting-pattern')||document.querySelectorAll('.degree-counting-answer').length!==1)throw Error('Legacy degree gauntlet changed modes');
        picker.value='scale-degree-counting';picker.dispatchEvent(new Event('change',{bubbles:true}));
        for(const [key,value]of [['fretboard-degree-counting-settings',oldDegreeSettings],['fretboard-gauntlet-settings',oldDegreeGauntlet]]){if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);}
        game.cleanup();game.configuration.set({mode:'single'});

        }
        const {default:ScaleChordDrills}=await import('./static/js/games/scale-chord-drills.js');
        const drillsConfig={size:3,roots:['C'],scales:['major']};
        const solveDrills=(count=3,wrongFirst=false)=>{
            const degree=Number(document.querySelector('.scale-chord-drill-prompt p').textContent.split(' ')[1]);
            const scale=buildScale('C','major').notes.map(getNoteIndex);
            if(Games.handleInstrument({type:'note',midi:62,instrument:'bass'})!=='Question repeated.')throw new Error('Drill repeat failed');
            if(wrongFirst){emit({type:'note',midi:37+scale[degree-1],instrument:'bass'});if(isAwaitingAdvance())throw new Error('Drill accepted wrong root');}
            for(let i=0;i<count;i++){
                emit({type:'note',midi:36+scale[(degree-1+i*2)%7],instrument:'bass'});
                if(i<count-1 && isAwaitingAdvance())throw new Error('Drill graded partial chord');
            }
            if(!isAwaitingAdvance())throw new Error('Drill rejected instrument chord');
        };
        const games=[];
        for (const option of picker.options) {
            if(option.value==='gauntlet') continue;
            if(option.value==='scale-chord-builder')ScaleChordBuilder.configuration.set(scaleConfig);
            if(option.value==='scale-chord-drills')ScaleChordDrills.configuration.set(drillsConfig);
            const roundEvents=[];observeRounds(event=>roundEvents.push(event));
            picker.value=option.value; picker.dispatchEvent(new Event('change',{bubbles:true}));
            if(option.value==='random') {
                document.getElementById('games-menu-btn').click();
                for(const input of document.querySelectorAll('#game-settings-body input[type=checkbox]')) {
                    input.checked=input.closest('label').textContent.includes('Degree Counting');
                    input.dispatchEvent(new Event('change'));
                }
                if(!document.querySelector('#game-settings-voice .app-version')?.textContent.includes('1.1.140')) throw new Error('Displayed version is stale');
                if(!document.querySelector('.voice-settings-voice select')?.selectedOptions[0]?.textContent.includes('Faye'))throw new Error('Bundled Faye is not the default voice');
                document.getElementById('game-settings-close').click();
            }
            const text=document.getElementById('game-content').textContent;
            if (!text.trim()) throw new Error('Empty game: '+option.value);
            if(option.value==='triad-shape-map'){
                if(!document.querySelector('.triad-map-diagram [data-note-label]'))throw new Error('Chord shape map is empty');
                const quality=document.querySelector('[data-quality-selector]');
                quality.value='min';quality.dispatchEvent(new Event('change'));
                await new Promise(resolve=>setTimeout(resolve,1200));
                if(!document.querySelector('.triad-map-diagram [data-note-label]'))throw new Error('Chord shape map quality update failed');
                games.push({id:option.value,referenceChart:true});continue;
            }
            const start=[...document.querySelectorAll('#game-content button')].find(b=>/^Start/.test(b.textContent));
            if (!start) throw new Error('No start control: '+option.value);
            start.click();
            await new Promise(resolve=>setTimeout(resolve,150));
            let positionSolved=false, diagnostic=null;
            const solved=()=>isAwaitingAdvance() || !!document.querySelector('#game-content .practice-next:not(:disabled)');
            if(!['ear-training','voice-leading','scale-chord-builder','scale-chord-drills'].includes(option.value)) {
                search: for(let pass=0;pass<8;pass++) for(let midi=28;midi<=58;midi++) {
                    Games.handleInstrument({type:'note',midi,instrument:'bass'});
                    if(solved()) break search;
                    const bases=[28,33,38,43];
                    for(let i=0;i<bases.length;i++) {
                        const fret=midi-bases[i];
                        if(fret>=0&&fret<=15) {
                            Games.handleInstrument({type:'position',midi,string:4-i,fret,instrument:'bass'});
                            if(solved()) break search;
                        }
                    }
                }
            }
            if(option.value==='scale-chord-builder')diagnostic=await solveScaleChord(true);
            if(option.value==='scale-chord-drills')solveDrills(3,true);
            if(option.value==='ear-training') search: for(let root=0;root<12;root++) for(const third of [3,4]) {
                Games.handleInstrument({type:'clear'});
                for(const offset of [0,third,7]) Games.handleInstrument({type:'note',midi:36+root+offset,instrument:'bass'});
                Games.handleInstrument({type:'commit'});
                if(solved())break search;
            }
            if(option.value==='voice-leading') {
                [...document.querySelectorAll('#game-content button')].find(b=>b.textContent==='Show suggestion').click();
                const positions=[...document.querySelectorAll('#game-content .marker')].filter(m=>parseFloat(m.querySelector('circle').getAttribute('stroke-width'))===3).map(m=>({string:Number(m.dataset.string),fret:Number(m.dataset.fret)}));
                Games.handleInstrument({type:'clear'});
                for(const p of positions) {
                    const midi=[28,33,38,43][4-p.string]+p.fret;
                    Games.handleInstrument({type:'note',midi,instrument:'bass'});
                    Games.handleInstrument({type:'position',...p,midi,instrument:'bass'});
                }
                Games.handleInstrument({type:'commit'});
                diagnostic={positions,feedback:document.querySelector('#game-content .voice-leading-feedback')?.textContent};
                positionSolved=positions.length>0&&!document.querySelector('#game-content .practice-next').disabled;
            }
            await new Promise(resolve=>setTimeout(resolve,50));
            const answered=solved()||positionSolved;
            const advanced=Games.handleInstrument({type:'note',midi:28,instrument:'bass'})==='Next question. Play your answer when ready.';
            const afterAdvance=document.getElementById('game-content').innerHTML;
            Games.handleInstrument({type:'position',midi:28,string:4,fret:0,instrument:'bass'});
            const consumedPluck=afterAdvance===document.getElementById('game-content').innerHTML;
            if(!roundEvents.some(event=>event.type==='presented') || !roundEvents.some(event=>event.type==='answered')) errors.push('Missing round scoring: '+option.value);
            observeRounds(null);
            games.push({id:option.value,diagnostic,started:!!document.querySelector('#game-content svg, #game-content .ear-training-btn, #game-content .degree-counting-round, #game-content .scale-chord-drill'),answered,advanced,consumedPluck,title:text.trim().slice(0,60)});
        }
        const {default:FretboardModes}=await import('./static/js/games/fretboard-drills.js');
        const {inversionQuestions}=await import('./static/js/core/fretboard-inversions.js');
        const oldDrills=localStorage.getItem('fretboard-drills-settings');
        for(const preferences of [{voicing:'full',stringCount:3},{voicing:'full',stringCount:2},{voicing:'full',stringCount:4},{voicing:'full',stringCount:'all'},{voicing:'shell',stringCount:2}])for(const chordType of ['maj','min','maj7','min7','7'])for(const inversion of (chordType==='maj'||chordType==='min'?[0,1,2]:[0,1,2,3])){
            localStorage.setItem('fretboard-drills-settings',JSON.stringify({mode:'chord-inversions',chordTypes:[chordType],inversions:[inversion],...preferences}));
            picker.value='fretboard-drills';picker.dispatchEvent(new Event('change',{bubbles:true}));FretboardModes.startRound();
            const marker=document.querySelector('.inversion-drill-round .marker-layer .marker');
            const candidates=inversionQuestions('bass',[chordType],[inversion],preferences);
            if(!candidates.length){if(!document.getElementById('game-content').textContent.includes('No playable questions'))throw new Error('Missing unavailable-shape message');continue;}
            if(!marker)throw new Error('Inversion reference marker missing');
            const target=document.querySelector('.inversion-drill-round').dataset.stringGroup;
            const q=candidates.find(q=>q.anchor.string===Number(marker.dataset.string)&&q.anchor.fret===Number(marker.dataset.fret)&&target===q.stringSet);
            if(!q)throw new Error('Inversion question has no playable answer');
            for(const p of q.solution){
                Games.handleInstrument({type:'note',midi:p.midi,instrument:'guitar'});
                Games.handleInstrument({type:'position',string:p.string,fret:p.fret,midi:p.midi,instrument:'guitar'});
            }
            if(!isAwaitingAdvance())throw new Error('Inversion rejected a legal ordered shape');
        }
        localStorage.setItem('fretboard-gauntlet-settings',JSON.stringify({sequence:[{game:'fretboard-drills',seconds:6}]}));
        picker.value='gauntlet';picker.dispatchEvent(new Event('change',{bubbles:true}));
        [...document.querySelectorAll('#game-content button')].find(b=>b.textContent==='Start gauntlet').click();
        if(!document.querySelector('.fret-identify-circle')||document.querySelector('.inversion-drill-round'))throw new Error('Legacy Gauntlet changed to inversion mode');
        picker.value='fretboard-drills';picker.dispatchEvent(new Event('change',{bubbles:true}));
        if(oldDrills===null)localStorage.removeItem('fretboard-drills-settings');else localStorage.setItem('fretboard-drills-settings',oldDrills);
        FretboardModes.configuration.set({mode:'note-finding'});
        const {IntervalTraining:StrictInterval}=await import('./static/js/games/interval-training.js');
        const beforeStrict=StrictInterval.configuration.get();
        picker.value='interval-training';picker.dispatchEvent(new Event('change',{bubbles:true}));
        StrictInterval.configuration.set({...beforeStrict,gameMode:'root-to-interval',enabledRoots:['C'],enabledIntervals:[3],strictAccidentals:true});
        StrictInterval.startRound();
        const spellingEvents=[];observeRounds(event=>spellingEvents.push(event));
        const promptBefore=document.querySelector('#game-content .question-interval').textContent;
        StrictInterval.handleNoteKey(3,'D#');
        if(isAwaitingAdvance()||spellingEvents.some(e=>e.type==='answered'))throw new Error('Spelling-only retry changed grading');
        if(document.querySelector('#game-content .question-interval').textContent!==promptBefore)throw new Error('Spelling retry replaced the prompt');
        StrictInterval.handleNoteKey(3,'Eb');if(!isAwaitingAdvance())throw new Error('Correct interval spelling rejected');
        StrictInterval.configuration.set({...beforeStrict,gameMode:'root-to-interval',enabledRoots:['C'],enabledIntervals:[3],strictAccidentals:false});
        StrictInterval.startRound();StrictInterval.handleNoteKey(3,'D#');if(!isAwaitingAdvance())throw new Error('Strict-off did not accept enharmonic answer');
        observeRounds(null);StrictInterval.configuration.set(beforeStrict);
        picker.value='scale-chord-drills';picker.dispatchEvent(new Event('change',{bubbles:true}));
        for(const rootInput of ['circle','spelling']){
            ScaleChordDrills.configuration.set({...drillsConfig,roots:['C#'],scales:['lydian'],askRoot:true,rootInput});
            for(let attempt=0;attempt<12;attempt++){
                ScaleChordDrills.startRound();
                const degree=Number(document.querySelector('.scale-chord-drill-prompt p').textContent.split(' ')[1]);
                const expected=buildScale('C#','lydian').notes[degree-1];
                const answers=document.querySelector('.scale-chord-drill-answers');
                if(!answers.hidden)throw new Error('Qualities exposed before root answer');
                if(rootInput==='circle'){
                    document.querySelector(`.chord-root-note[data-pitch="${getNoteIndex(expected)}"]`).click();
                }else{
                    Games.handleInstrument({type:'note',midi:48+getNoteIndex(expected),instrument:'guitar'});
                    if(!answers.hidden)throw new Error('Audio bypassed spelling check');
                    const wrong=[...document.querySelectorAll('.chord-root-note')].find(b=>b.textContent!==expected[0]);
                    wrong.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
                    if(!answers.hidden)throw new Error('Wrong spelling accepted');
                    const letter=[...document.querySelectorAll('.chord-root-note')].find(b=>b.textContent===expected[0]);
                    for(const accidental of expected.slice(1))letter.dispatchEvent(new KeyboardEvent('keydown',{key:accidental==='#'?'ArrowRight':'ArrowLeft',bubbles:true}));
                    letter.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
                }
                if(answers.hidden||isAwaitingAdvance())throw new Error('Root did not transition to quality stage');
                const {drillChord}=await import('./static/js/core/scale-chord-drills.js');
                const quality=drillChord('C#','lydian',degree,3).label;
                [...answers.querySelectorAll('button')].find(b=>b.querySelector('strong').textContent===quality).click();
                if(!isAwaitingAdvance())throw new Error('Root-plus-quality round did not complete');
            }
        }
        ScaleChordDrills.configuration.set({...drillsConfig,askRoot:false,rootInput:'circle'});
        localStorage.setItem('fretboard-gauntlet-settings',JSON.stringify({sequence:[{game:'interval-training',seconds:6},{game:'interval-training',seconds:6}]}));
        picker.value='gauntlet';picker.dispatchEvent(new Event('change',{bubbles:true}));
        const {IntervalTraining}=await import('./static/js/games/interval-training.js');
        const originalMode=IntervalTraining.configuration.get().gameMode;
        const originalSaved=localStorage.getItem('fretboard-interval-training-settings');
        for(const [i,modeValue] of ['interval-to-root','interval-to-interval'].entries()) {
            if(i===0) document.getElementById('games-menu-btn').click();
            const entryHost=document.getElementById(i===0?'game-settings-body':'game-content');
            entryHost.querySelector(`[aria-label="Settings for game ${i+1}"]`).click();
            const dialog=document.querySelector('.gauntlet-configuration');
            const modeSelect=[...dialog.querySelectorAll('select')].find(select=>[...select.options].some(option=>option.value==='interval-to-root'));
            modeSelect.value=modeValue;modeSelect.dispatchEvent(new Event('change',{bubbles:true}));
            dialog.querySelector('button').click();
            if(i===0) document.getElementById('game-settings-close').click();
        }
        const configured=JSON.parse(localStorage.getItem('fretboard-gauntlet-settings')).sequence;
        if(configured[0].settings.gameMode!=='interval-to-root' || configured[1].settings.gameMode!=='interval-to-interval' || localStorage.getItem('fretboard-interval-training-settings')!==originalSaved || IntervalTraining.configuration.get().gameMode!==originalMode) throw new Error('Entry settings leaked into another entry or normal settings');
        const setField=(label,value)=>{const input=document.querySelector(`[aria-label="${label}"]`);input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));};
        const clickNamed=text=>[...document.querySelectorAll('#game-content button')].find(button=>button.textContent===text).click();
        setField('Gauntlet name','Morning practice');setField('Name for step 1','Find the root');setField('Name for step 2','Between intervals');clickNamed('Save routine');
        setField('Gauntlet name','Evening practice');setField('Name for step 1','Evening root');clickNamed('Save as new');
        clickNamed('New routine');clickNamed('Add game');
        if(document.querySelector('[aria-label="Minutes for game 1"]').value!=='1') throw new Error('New step does not default to one minute');
        const savedPicker=document.querySelector('[aria-label="Saved gauntlets"]');savedPicker.value=[...savedPicker.options].find(option=>option.textContent==='Morning practice').value;clickNamed('Load routine');
        const loaded=JSON.parse(localStorage.getItem('fretboard-gauntlet-settings'));
        if(loaded.routines.length!==2 || loaded.name!=='Morning practice' || loaded.sequence[0].name!=='Find the root' || loaded.sequence[1].settings.gameMode!=='interval-to-interval' || loaded.sequence[0].seconds!==6) throw new Error('Named routine did not restore its independent steps');
        [...document.querySelectorAll('#game-content button')].find(b=>b.textContent==='Start gauntlet').click();
        if(IntervalTraining.configuration.get().gameMode!=='interval-to-root') throw new Error('First entry configuration not applied');
        const gauntletStarted=!!document.querySelector('.gauntlet-status');
        for(let midi=28;midi<=58;midi++) { Games.handleInstrument({type:'note',midi,instrument:'bass'}); if(isAwaitingAdvance())break; }
        await new Promise(resolve=>setTimeout(resolve,6500));
        const switched=document.querySelector('.gauntlet-status')?.textContent.includes('2/2') && IntervalTraining.configuration.get().gameMode==='interval-to-interval';
        await new Promise(resolve=>setTimeout(resolve,6200));
        const report=JSON.parse(localStorage.getItem('fretboard-gauntlet-settings')).lastReport;
        if(report[0]?.name!=='Find the root' || JSON.parse(localStorage.getItem('fretboard-gauntlet-settings')).lastReportName!=='Morning practice') throw new Error('Result names missing');
        if(IntervalTraining.configuration.get().gameMode!==originalMode || localStorage.getItem('fretboard-interval-training-settings')!==originalSaved) throw new Error('Normal settings not restored after Gauntlet');
        const gauntletPassed=gauntletStarted && switched && report.length===2 && report.every(row=>row.played===6 && row.presented>=1) && report[0].answered===1 && report[1].answered===0 && !document.querySelector('.gauntlet-status');
        if(!gauntletPassed) errors.push('Gauntlet timed transition or scoring failed: '+JSON.stringify(report));
        games.push({id:'gauntlet',started:gauntletStarted,answered:gauntletPassed,advanced:!!switched,consumedPluck:true});
        for(const count of [4,5,6,7]){
            picker.value='interval-training';picker.dispatchEvent(new Event('change',{bubbles:true}));
            ScaleChordBuilder.configuration.set({...scaleConfig,chordSize:count,chordSizes:[count]});
            picker.value='scale-chord-builder';picker.dispatchEvent(new Event('change',{bubbles:true}));
            [...document.querySelectorAll('#game-content button')].find(b=>/^Start/.test(b.textContent)).click();
            await solveScaleChord(false,count);
        }
        picker.value='interval-training';picker.dispatchEvent(new Event('change',{bubbles:true}));
        ScaleChordBuilder.configuration.set({...scaleConfig,chordSize:null,chordSizes:[5,7]});
        picker.value='scale-chord-builder';picker.dispatchEvent(new Event('change',{bubbles:true}));
        [...document.querySelectorAll('#game-content button')].find(b=>/^Start/.test(b.textContent)).click();
        await solveScaleChord(false,5);
        ScaleChordBuilder.configuration.set(scaleConfig);
        localStorage.setItem('fretboard-gauntlet-settings',JSON.stringify({sequence:[{game:'scale-chord-builder',seconds:6,settings:{...scaleConfig,chordSize:7,chordSizes:[7]},name:'Scale thirteenths'},{game:'scale-chord-drills',seconds:6,settings:{...drillsConfig,size:7},name:'Drill thirteenths'}]}));
        picker.value='interval-training';picker.dispatchEvent(new Event('change',{bubbles:true}));
        picker.value='gauntlet';picker.dispatchEvent(new Event('change',{bubbles:true}));
        const builderOption=[...document.querySelectorAll('#game-content option')].find(option=>option.value==='scale-chord-builder');
        if(!builderOption)throw new Error('Scale Chord Builder missing from Gauntlet editor');
        document.querySelector('[aria-label="Settings for game 1"]').click();
        if(document.querySelector('.gauntlet-configuration [aria-label="Chord size"]')?.value!=='7')throw new Error('Gauntlet single chord-size dropdown missing');
        if(!document.querySelector('.gauntlet-configuration').textContent.includes('Degree display'))throw new Error('Scale chord settings unavailable in Gauntlet');
        document.querySelector('.gauntlet-configuration button').click();
        [...document.querySelectorAll('#game-content button')].find(b=>b.textContent==='Start gauntlet').click();
        if(!document.querySelector('#game-content .question-interval').textContent.includes('thirteenth'))throw new Error('Gauntlet chord size was not applied');
        await solveScaleChord(false,7);
        await new Promise(resolve=>setTimeout(resolve,6300));
        solveDrills(7);
        await new Promise(resolve=>setTimeout(resolve,6300));
        const scaleReport=JSON.parse(localStorage.getItem('fretboard-gauntlet-settings')).lastReport;
        if(scaleReport.length!==2 || scaleReport[1].game!=='scale-chord-drills' || scaleReport[1].correct!==1 || scaleReport[0].game!=='scale-chord-builder' || scaleReport[0].correct!==1 || scaleReport[0].answered!==1 || scaleReport[0].unavailable)throw new Error('Scale chord Gauntlet scoring failed');
        if(games.some(g=>!g.referenceChart&&(!g.started||!g.answered||!g.advanced||!g.consumedPluck))) errors.push('Some games did not start or accept an answer');
        const {bundledPrompt,playBundledVoice}=await import('./static/js/core/bundled-voice.js');
        const promptClips=bundledPrompt('C sharp. Major third.');
        if(promptClips?.length!==2)throw new Error('Bundled musical prompt did not resolve');
        for(const clip of promptClips){
            const response=await fetch('./static/audio/faye/'+clip.file);
            if(!response.ok || (await response.arrayBuffer()).byteLength<100)throw new Error('Bundled voice asset missing');
        }
        const {hasNativeSpeech,nativeSpeech}=await import('./static/js/core/native-playback.js');
        {
            await new Promise((resolve,reject)=>{
                const timer=setTimeout(()=>reject(new Error('Native bundled voice completion timed out')),8000);
                const completed=success=>{clearTimeout(timer);success?resolve():reject(new Error('Bundled voice playback failed'));};
                if(hasNativeSpeech())nativeSpeech('C sharp. Major third.',{clips:promptClips,volume:0,rate:1},completed);
                else if(!playBundledVoice(promptClips,{volume:0,rate:1},completed)){clearTimeout(timer);reject(new Error('Bundled playback unavailable'));}
            });
        }
        const {APP_VERSION}=await import('./static/js/app/version.js');
        mode.value='scale'; mode.dispatchEvent(new Event('change',{bubbles:true}));
        emit({type:'preview',midi:43,instrument:'bass'});
        mode.value='phrase-trail';mode.dispatchEvent(new Event('change',{bubbles:true}));
        const trail=document.getElementById('phrase-trail');
        emit({type:'listening',active:true});emit({type:'preview-clear'});
        if(trail.querySelector('.phrase-trail-caption').textContent.includes('Start audio'))throw new Error('Phrase Trail asks to start active audio');
        emit({type:'listening',active:false});
        if(!trail.querySelector('.phrase-trail-caption').textContent.includes('Start audio'))throw new Error('Phrase Trail missing stopped-audio guidance');
        const trailRoot=trail.querySelector('select');trailRoot.value='0';trailRoot.dispatchEvent(new Event('change'));
        emit({type:'note',midi:60,instrument:'bass'});
        const cursor=trail.querySelector('.phrase-trail-marker');
        if(Number(cursor.getAttribute('cy'))!==24)throw new Error('Phrase Trail first note misplaced');
        emit({type:'note',midi:66,instrument:'bass'});
        await new Promise(resolve=>setTimeout(resolve,70));
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches && (Math.abs(Number(cursor.getAttribute('cx'))-100)>0.01 || Number(cursor.getAttribute('cy'))<=24 || Number(cursor.getAttribute('cy'))>176))throw new Error('Phrase Trail is not moving along a straight chord');
        await new Promise(resolve=>setTimeout(resolve,200));
        if(Math.abs(Number(cursor.getAttribute('cy'))-176)>0.01)throw new Error('Phrase Trail target misplaced');
        trailRoot.value='6';trailRoot.dispatchEvent(new Event('change'));
        const rootDot=trail.querySelector('[data-pitch="6"]');
        if(rootDot.querySelectorAll('text')[1].textContent!=='1' || rootDot.querySelector('circle').getAttribute('fill')!=='#000')throw new Error('Phrase Trail root labels/colors not updated');
        for(const midi of [67,69,71])emit({type:'note',midi,instrument:'bass'});
        const lines=()=>Array.from(trail.querySelectorAll('.phrase-trail-connector'));
        if(lines().length!==3 || lines().map(line=>line.getAttribute('stroke')).join(',')!=='#bdbdbd,#777,#222')throw new Error('Phrase Trail history or age colors wrong');
        emit({type:'note',midi:71,instrument:'bass'});
        await new Promise(resolve=>setTimeout(resolve,1000));
        if(lines().length!==3)throw new Error('Phrase Trail history disappeared or repeated note added a segment');
        trailRoot.value='0';trailRoot.dispatchEvent(new Event('change'));
        if(lines().length!==3)throw new Error('Root change erased Phrase Trail history');
        for(const midi of [43,47,50,53])emit({type:'note',midi,instrument:'bass'});
        const stableCircleBounds=trail.querySelector('svg').getBoundingClientRect();
        const chordReadout=trail.querySelector('.phrase-trail-chord');
        if(!chordReadout.textContent.includes('G7') || !chordReadout.textContent.includes('Root degree 5 of C'))throw new Error('Phrase Trail chord context missing');
        trailRoot.value='7';trailRoot.dispatchEvent(new Event('change'));
        if(!chordReadout.textContent.includes('Root degree 1 of G'))throw new Error('Phrase Trail chord context did not follow root');
        for(const midi of [48,51,58,60])emit({type:'note',midi,instrument:'bass'});
        await new Promise(resolve=>setTimeout(resolve,80));
        const afterChordBounds=trail.querySelector('svg').getBoundingClientRect();
        if(Math.abs(stableCircleBounds.top-afterChordBounds.top)>0.5 || Math.abs(stableCircleBounds.height-afterChordBounds.height)>0.5)throw new Error('Phrase Trail circle shifts when chord readout changes');
        if(trail.querySelectorAll('svg > g[data-pitch]').length!==12)throw new Error('Phrase Trail duplicated note markers');
        trail.querySelector('button').click();
        if(!trail.hidden || document.querySelector('.app-container').hidden)throw new Error('Phrase Trail did not restore main mode');
        return {phraseTrailPassed:true,liveFretboardPassed:true,version:APP_VERSION,ready:true,errors,tone:typeof Tone,gameCount:games.length,games,instrument:document.querySelector('input[name="instrument"]:checked').value};
    })()
    """#
    host.webView.callAsyncJavaScript("return await \(script)",arguments:[:],in:nil,in:.page) { result in
        let output: [String:Any]
        switch result {
        case .success(let value): output=value as? [String:Any] ?? ["error":"Invalid result"]
        case .failure(let error): output=["error":error.localizedDescription,"detail":String(describing:(error as NSError).userInfo)]
        }
        let directory=Bundle.main.bundleURL.deletingLastPathComponent()
        if let data=try? JSONSerialization.data(withJSONObject:output,options:[.prettyPrinted,.sortedKeys]) { try? data.write(to:directory.appendingPathComponent("smoke.json")) }
        host.webView.takeSnapshot(with:nil) { image,error in
            if let tiff=image?.tiffRepresentation, let bitmap=NSBitmapImageRep(data:tiff), let png=bitmap.representation(using:.png,properties:[:]) {
                try? png.write(to:directory.appendingPathComponent("smoke.png"))
            }
            if let view=window.contentView, let bitmap=view.bitmapImageRepForCachingDisplay(in:view.bounds) {
                view.cacheDisplay(in:view.bounds,to:bitmap)
                if let png=bitmap.representation(using:.png,properties:[:]) { try? png.write(to:directory.appendingPathComponent("window.png")) }
            }
            NSApp.terminate(nil)
        }
    }
}
