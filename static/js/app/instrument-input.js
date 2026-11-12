import { phraseTrailVisible, showPhraseNote, clearPhraseNote } from './phrase-trail.js';
import { addFindAudioNote, clearFindMarkers } from './find-mode.js';
import { createPlayedNoteInput } from './played-note-input.js';
import { Games } from '../games/framework.js';
import { state } from './state.js';
import { validInstrumentEvent } from '../core/instrument-answer.js';

// Only enabled by the native host; the normal website's UI and input are untouched.
export function initInstrumentInput() {
    const bridge = globalThis.webkit?.messageHandlers?.instrument;
    if (!bridge) return;
    const played = createPlayedNoteInput(state);
    const report = data => bridge.postMessage(data);
    document.addEventListener('fretboard-instrument', event => {
        const data = event.detail;
        if (data?.type === 'configure' && ['bass','guitar'].includes(data.instrument)) {
            if (data.platform === 'ios') {
                document.documentElement.classList.add('native-ios');
                for (const selector of ['#app-settings', '.game-settings-header']) {
                    const settings = document.querySelector(selector);
                    if (!settings || settings.querySelector('.native-audio-controls')) continue;
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.className = 'native-audio-controls';
                    button.textContent = 'Audio controls';
                    button.addEventListener('click', () => {
                        document.getElementById('app-settings')?.hidePopover();
                        report({type:'open-audio'});
                    });
                    settings.append(button);
                }
            }
            if (state.instrument !== data.instrument) {
                const radio = document.querySelector(`input[name="instrument"][value="${data.instrument}"]`);
                if (radio) { radio.checked = true; radio.dispatchEvent(new Event('change', { bubbles:true })); }
            }
            return;
        }
        if (!validInstrumentEvent(data)) return;
        if (data.instrument && data.instrument !== state.instrument) return;
        if (data.type === 'preview-clear') { played.clear(); clearPhraseNote(); return; }
        if(phraseTrailVisible()){
            if(data.type==='note')showPhraseNote(data.midi);
            if(data.type==='clear')clearPhraseNote();
            return;
        }
        if (data.type === 'preview') {
            if (Games.getState().active) played.clear(); else played.show(data);
            return;
        }
        if (!Games.getState().active) {
            if (['f.chord','f.scale'].includes(state.mode)) {
                if (data.type === 'note') { played.show(data); report({status:addFindAudioNote(data.midi)}); }
                if (data.type === 'clear') { played.clear(); clearFindMarkers(); }
                return;
            }
            if (data.type === 'note') report({status:played.show(data)});
            if (data.type === 'clear') played.clear();
            return;
        }
        played.clear();
        report({status:Games.handleInstrument(data)});
    });
    document.addEventListener('change', event => {
        if (event.target.matches('input[name="instrument"]')) {
            const active = Games.getState().active;
            if (active) Games.deactivate();
            Games.configureVoiceLeading({instrument:state.instrument,userProgressions:state.userProgressions});
            if (active) Games.activate();
            report({instrument:state.instrument});
        }
        if (event.target.matches('#games-select, #mode-select, input[name="instrument"]')) { played.clear(); report({type:'reset'}); }
    });
    report({type:'ready'});
}
