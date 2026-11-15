import {hasNativeVoiceInput,NativeVoiceRecognition,setNativeVoiceSession} from '../core/native-voice-input.js';
import {gradeSpokenSequence} from './spoken-sequence.js';
import * as Voice from './voice.js';
import * as Theory from '../core/music-theory.js';
import * as Session from './session.js';
import { createVoiceInput } from './voice-input.js';
import {playError,playSpellingRetry,playChord,getParams} from '../core/sound.js';
import { unlockVoiceCue, playVoiceCue, playPositiveCue, nativeListeningCue } from './voice-cue.js';

export function createIntervalVoice({ getState, question, submit, next, strictAccidentals = () => false, onSequenceMistake = () => {}, restart, roundSounds, inputFactory = createVoiceInput, positiveSound = playPositiveCue, spellingSound = playSpellingRetry, errorSound = playError, chordSound = (notes,isCurrent) => playChord(notes,3,undefined,{isCurrent}), wait = ms => new Promise(resolve=>setTimeout(resolve,ms)) }) {
    let roundComplete = false, batching = false;
    let bar = null, button = null, label = null, lastStatus = 'Voice answers off.';
    const recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const controller = inputFactory({
        Recognition: function(){const Type=hasNativeVoiceInput()?NativeVoiceRecognition:recognition;if(!Type)throw new Error('Speech recognition unavailable');return new Type();},
        isHidden: () => document.hidden&&!hasNativeVoiceInput(),
        onListening: isCurrent => hasNativeVoiceInput() ? nativeListeningCue(isCurrent) : playVoiceCue(isCurrent),
        acceptsSequence: () => { const s=getState();return (s.activeMode==='scale-builder'?s.scaleNotes:s.activeMode==='chord-builder'?s.chordNotes:[])?.length>1; },
        expectedNoteCount: () => { const s=getState(); const notes=s.activeMode==='scale-builder'?s.scaleNotes:s.activeMode==='chord-builder'?s.chordNotes:[]; return s.answered?0:Math.max(0,(notes?.length||0)-(s.currentDegreeIndex||0)); },
        onSequence: answerSequence,
        speak: (text, done) => Voice.speak(text, done, { force:true }), cancelSpeech: Voice.cancel,
        onStatus({ message, enabled }) {
            setNativeVoiceSession(enabled);
            lastStatus = message;
            if (label) label.textContent = message;
            if (button) button.textContent = enabled ? 'Pause voice' : 'Resume voice';
        },
        onAnswer(note,spelling) { if (roundComplete) { controller.say('Say next to start another round.'); return; } submit(note, (note - getState().currentRootIndex + 12) % 12,spelling); },
        onCommand(command) {
            if (command === 'repeat') { if (roundComplete) controller.say('Round complete. Say next to start another round.'); else announce(); }
            if (command === 'next') {
                if (roundComplete) { roundComplete = false; restart(); }
                else if (getState().answered) { Session.setAwaitingAdvance(false); next(); }
                else controller.say('Answer this question first. ' + question());
            }
        }
    });
    function announce() {
        roundComplete = false;
        if (controller.enabled) controller.say(question() + (getState().answered ? '. Say next to continue.' : ''));
        else Voice.speak(question(), () => {
            if (!controller.enabled && !Voice.isEnabled()) roundSounds();
        });
    }
    function expected() {
        const s = getState();
        if (s.activeMode === 'scale-builder') return s.scaleNotes[s.currentDegreeIndex];
        if (s.activeMode === 'chord-builder') return s.chordNotes[s.currentDegreeIndex];
        if (s.activeMode === 'interval-to-root') return s.currentRootIndex;
        return (s.currentRootIndex + (s.activeMode === 'interval-to-interval' ? s.targetSemitone : s.currentSemitone)) % 12;
    }
    function answer(note, action) {
        if (batching || !controller.enabled) { action(); return; }
        const s = getState();
        if (s.answered || s.inputLocked) {
            if (controller.enabled) controller.say(s.answered ? 'Say next for the next question.' : 'Please try again.');
            return;
        }
        const correct = note === expected();
        action();
        if (controller.enabled) {
            const advance = correct && getState().answered;
            const heard = Voice.spokenNote(Theory.getNoteName(note, Theory.shouldUseFlats(s.currentRoot)));
            controller.say(correct ? '' : `${heard} is wrong.`, advance ? () => {
                Session.setAwaitingAdvance(false);
                next();
            } : undefined, correct && Session.getState().soundEnabled ? async isCurrent => {
                await positiveSound(isCurrent);
                // Let the success cue finish before starting the next question.
                await new Promise(resolve => setTimeout(resolve, 500));
            } : undefined);
        }
    }
    function answerSequence(notes) {
        const s=getState();
        if(roundComplete||s.answered||s.inputLocked){controller.say('Say next to continue.');return;}
        const expectedNotes=s.activeMode==='scale-builder'?s.scaleNotes:s.chordNotes;
        const wholeAnswer=s.currentDegreeIndex===0&&notes.length===expectedNotes?.length;
        const outcomes=gradeSpokenSequence(s,notes,strictAccidentals());
        const correct=outcomes.every(value=>value==='correct');
        if(correct){
            batching=true;
            try{for(const item of notes)submit(item.note,(item.note-s.currentRootIndex+12)%12,item.spelling);}
            finally{batching=false;}
        }else if(outcomes.includes('wrong')){s.hadMistake=true;onSequenceMistake();}
        const advance=correct&&getState().answered;
        controller.say('',advance?()=>{Session.setAwaitingAdvance(false);next();}:undefined,async isCurrent=>{
            if(!Session.getState().soundEnabled||!isCurrent())return;
            if(advance&&wholeAnswer){
                const duration=await chordSound(notes.map(item=>item.spelling||Theory.getNoteName(item.note)),isCurrent);
                if(isCurrent())await wait(Number.isFinite(duration)?duration:1400);
                return;
            }
            for(const outcome of outcomes){
                if(!isCurrent())return;
                if(outcome==='correct')await positiveSound(isCurrent);
                else if(outcome==='spelling')await spellingSound(isCurrent);
                else await errorSound(isCurrent);
                await wait(750);
            }
        },false,Math.max(2000,outcomes.length*1500,wholeAnswer?((notes.length-1)*getParams().strumDelay+getParams().noteDuration+getParams().release+getParams().reverbDecay)*1000+15000:0));
    }
    function mount(container) {
        container.classList.toggle('interval-voice-calibrated',!!container.querySelector('.magsafe-circle'));
        bar = document.createElement('div'); bar.className = 'interval-voice-controls';
        button = document.createElement('button'); button.type = 'button';
        button.className = 'game-setting-btn';
        button.textContent = controller.enabled ? 'Pause voice' : 'Start voice answers';
        label = document.createElement('p'); label.setAttribute('role','status'); label.textContent = lastStatus;
        button.addEventListener('click',event => {
            event.stopPropagation();
            if (controller.enabled) controller.pause();
            else {
                if (!window.isSecureContext&&!hasNativeVoiceInput()) { label.textContent = 'Microphone requires HTTPS. Open the secure app address.'; return; }
                unlockVoiceCue(); controller.start();
            }
        });
        bar.addEventListener('click',event=>event.stopPropagation());
        bar.append(button,label); container.append(bar);
    }
    window.addEventListener('resize',()=>{
        const container = bar?.parentElement;
        if (container) container.classList.toggle('interval-voice-calibrated',!!container.querySelector('.magsafe-circle'));
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden && controller.enabled&&!hasNativeVoiceInput())controller.pause('Paused in the background. Tap Resume voice when ready.');});
    document.addEventListener('native-voice-stopped',event=>{if(controller.enabled)controller.pause(event.detail?.message||'Voice listening stopped. Tap Resume voice.');});
    return { mount, announce, answer,
        retrySpelling() {
            if(controller.enabled)controller.say('',undefined,isCurrent=>Session.getState().soundEnabled?spellingSound(isCurrent):undefined);
            else if(Session.getState().soundEnabled)spellingSound();
        },
        get enabled() { return controller.enabled; },
        pause: () => { if(controller.enabled) controller.pause(); },
        stop: () => { controller.stop(); setNativeVoiceSession(false); roundComplete = false; bar = button = label = null; lastStatus = 'Voice answers off.'; },
        finish() { roundComplete = true; if(controller.enabled) controller.say(`Round complete. ${getState().correctCount} correct. Say next to log your results and start another round.`); }
    };
}
