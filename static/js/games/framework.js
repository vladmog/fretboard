import IntervalCounting from './interval-counting.js';
import TriadShapeMap from './triad-shape-map.js';
import ScaleChordDrills from './scale-chord-drills.js';
import {playSuccess} from '../core/sound.js';
import { createGauntletGame } from './gauntlet-game.js';
import { createRandomGame } from './random-game.js';
import { versionLabel } from '../app/version.js';
import { createInstrumentAdvanceGate } from './instrument-advance.js';
/**
 * Games Framework
 * Mode switching, controls box, modal, and game routing
 */

import { IntervalTraining, BlindIntervalTraining, ScaleChordBuilder } from './interval-training.js';
import EarTraining from './ear-training.js';
import ChromaticCircleDrills from './chromatic-circle-drills.js';
import ScaleDegreeCounting from './scale-degree-counting.js';
import FretboardDrills, {createFretboardDrills} from './fretboard-drills.js';
const HearPlay = createFretboardDrills(true);
import IntervalId from './interval-id.js';
import NoteId from './note-id.js';
import IntervalLocator from './interval-locator.js';
import NoteLocator from './note-locator.js';
import VoiceLeading from './voice-leading.js';
import NearestNote from './nearest-note.js';
import NoteInBox from './note-in-box.js';
import NoteOnString from './note-on-string.js';
import { gameState, isAwaitingAdvance, setAwaitingAdvance, markReady } from './session.js';
import * as NoteKeyboard from './note-keyboard.js';
import * as Voice from './voice.js';
import { createSettingsStore } from './storage.js';
import * as Blackout from './blackout.js';

export const Games = (function() {
    'use strict';

    const instrumentAdvance = createInstrumentAdvanceGate();

    // Game registry - maps game IDs to game modules
    const GAMES = {
        'scale-chord-builder': ScaleChordBuilder,
        'scale-chord-drills': ScaleChordDrills,
        'interval-training': IntervalTraining,
        'blind-interval-training': BlindIntervalTraining,
        'ear-training': EarTraining,
        'chromatic-circle-drills': ChromaticCircleDrills,
        'fretboard-drills': FretboardDrills,
        'hear-play': HearPlay,
        'triad-shape-map': TriadShapeMap,
        'scale-degree-counting': ScaleDegreeCounting,
        'interval-counting': IntervalCounting,
        'interval-id': IntervalId,
        'note-id': NoteId,
        'interval-locator': IntervalLocator,
        'voice-leading': VoiceLeading,
        'nearest-note': NearestNote,
        'note-in-box': NoteInBox,
        'note-on-string': NoteOnString,
        'note-locator': NoteLocator
    };

    const timedGames = {...GAMES};
    GAMES.gauntlet = createGauntletGame(timedGames, () => GAME_NAMES);
    GAMES.random = createRandomGame(timedGames, () => GAME_NAMES);


    const selectionStore = createSettingsStore('fretboard-games-settings', {
        lastGame: 'interval-training'
    }, settings => {
        if (!Object.hasOwn(GAMES, settings.lastGame)) settings.lastGame = 'interval-training';
    });
    selectionStore.load();
    gameState.currentGame = selectionStore.settings.lastGame;

    const GAME_NAMES = {
        random: 'Random',
        gauntlet: 'Gauntlet',
        'scale-chord-builder': 'Scale Chord Builder',
        'scale-chord-drills': 'Scale Chord Drills',
        'interval-training': 'Interval Training',
        'blind-interval-training': 'Blind Interval Training',
        'ear-training': 'Ear Training',
        'chromatic-circle-drills': 'Chromatic Circle Drills',
        'fretboard-drills': 'Fretboard Drills',
        'hear-play': 'Hear It, Play It',
        'scale-degree-counting': 'Degree Counting',
        'interval-counting': 'Interval Counting',
        'triad-shape-map': 'Chord Shape Map',
        'interval-id': 'Interval ID',
        'note-id': 'Note ID',
        'interval-locator': 'Interval Locator',
        'voice-leading': 'Voice leading',
        'nearest-note': 'Nearest note',
        'note-in-box': 'Note in a box',
        'note-on-string': 'Note on a string',
        'note-locator': 'Note Locator'
    };

    function activate() {
        const picker = document.getElementById('games-select');
        if (picker) picker.value = gameState.currentGame;
        gameState.active = true;
        setControlsOpen(false);
        setAwaitingAdvance(false);
        const panel = document.getElementById('games-panel');
        if (panel) panel.style.display = 'block';

        const game = getCurrentGame();
        if (game && game.renderTitlePage) {
            game.renderTitlePage();
        }

        updateSoundButton();
        NoteKeyboard.attach(handleNoteKey, repeatQuestion, tryAdvance);
        Blackout.attach(hasKeyboardInput);
    }

    function deactivate() {
        gameState.active = false;
        setControlsOpen(false);
        setAwaitingAdvance(false);
        const panel = document.getElementById('games-panel');
        if (panel) panel.style.display = 'none';

        const game = getCurrentGame();
        if (game && game.cleanup) {
            game.cleanup();
        }

        NoteKeyboard.detach();
        Blackout.detach();
        Voice.cancel();
        closeModal();
    }

    // Keyboard note input: route to the current game's optional hook
    function handleNoteKey(noteIndex, spelling) {
        if (!gameState.active) return;
        const game = getCurrentGame();
        if (game && game.handleNoteKey) game.handleNoteKey(noteIndex, spelling);
    }

    // Enter: advance once answered; otherwise re-announce / replay the
    // current question (optional game hook)
    function repeatQuestion() {
        if (!gameState.active) return;
        if (tryAdvance()) return;
        const game = getCurrentGame();
        if (game && game.repeatQuestion) game.repeatQuestion();
    }

    // Shared by tap-anywhere and Space: advance once answered
    function tryAdvance() {
        if (!isAwaitingAdvance()) return false;
        setAwaitingAdvance(false);
        const game = getCurrentGame();
        if (game && game.advance) game.advance();
        return true;
    }

    // Games playable without looking via keyboard can be blacked out
    function hasKeyboardInput() {
        const game = getCurrentGame();
        return !!(game && (game.handleNoteKey || game.repeatQuestion));
    }

    function getCurrentGame() {
        return GAMES[gameState.currentGame] || null;
    }

    function updateSoundButton() {
        const btn = document.getElementById('games-sound-btn');
        if (btn) {
            if (gameState.soundEnabled) {
                btn.classList.add('games-sound-on');
                btn.textContent = 'Sound';
            } else {
                btn.classList.remove('games-sound-on');
                btn.textContent = 'Sound';
            }
        }
    }

    function openModal() {
        setControlsOpen(false);
        const modal = document.getElementById('game-settings-modal');
        if (!modal) return;
        getCurrentGame()?.pauseVoice?.();

        const body = document.getElementById('game-settings-body');
        const title = document.getElementById('game-settings-title');
        if (title) {
            title.textContent = GAME_NAMES[gameState.currentGame] || 'Settings';
        }

        const game = getCurrentGame();
        if (game && game.renderSettings && body) {
            game.renderSettings(body);
        }

        // Global voice settings live in their own container after the game's
        // body, so games that re-render their body don't wipe them out
        if (body) {
            let voiceBox = document.getElementById('game-settings-voice');
            if (!voiceBox) {
                voiceBox = document.createElement('div');
                voiceBox.id = 'game-settings-voice';
                voiceBox.className = 'voice-settings';
                body.after(voiceBox);
            }
            Voice.renderVoiceSettings(voiceBox);
            voiceBox.append(versionLabel());
        }

        modal.style.display = 'flex';
    }

    function closeModal() {
        const modal = document.getElementById('game-settings-modal');
        if (modal) modal.style.display = 'none';
        if (gameState.active) document.getElementById('games-controls-toggle')?.focus();
    }

    function setControlsOpen(open, restoreFocus = false) {
        const controls = document.getElementById('games-controls');
        const toggle = document.getElementById('games-controls-toggle');
        if (controls) controls.hidden = !open;
        if (toggle) {
            toggle.setAttribute('aria-expanded', String(open));
            if (restoreFocus) toggle.focus();
        }
    }

    function initEventListeners() {
        const toggle = document.getElementById('games-controls-toggle');
        toggle?.addEventListener('click', () => setControlsOpen(toggle.getAttribute('aria-expanded') !== 'true'));
        document.addEventListener('pointerdown', event => {
            if (!event.target.closest('#games-controls, #games-controls-toggle')) setControlsOpen(false);
        });
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && toggle?.getAttribute('aria-expanded') === 'true') {
                setControlsOpen(false, true);
                event.stopPropagation();
            }
        });
        // Back button
        const backBtn = document.getElementById('games-back-btn');
        if (backBtn) {
            backBtn.addEventListener('click', () => {
                setAwaitingAdvance(false);
                const modeSelect = document.getElementById('mode-select');
                if (modeSelect) {
                    modeSelect.value = gameState.previousMode;
                    modeSelect.dispatchEvent(new Event('change', { bubbles: true }));
                }
            });
        }

        // Sound toggle
        const soundBtn = document.getElementById('games-sound-btn');
        if (soundBtn) {
            soundBtn.addEventListener('click', () => {
                gameState.soundEnabled = !gameState.soundEnabled;
                updateSoundButton();
            });
        }

        // Menu button
        const menuBtn = document.getElementById('games-menu-btn');
        if (menuBtn) {
            menuBtn.addEventListener('click', openModal);
        }

        // Modal close button
        const closeBtn = document.getElementById('game-settings-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', closeModal);
        }

        // Modal backdrop click
        const modal = document.getElementById('game-settings-modal');
        if (modal) {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) closeModal();
            });
        }

        // Game select dropdown
        const gameSelect = document.getElementById('games-select');
        if (gameSelect) {
            gameSelect.addEventListener('change', (e) => {
                setAwaitingAdvance(false);
                Voice.cancel();
                Blackout.hide();
                const game = getCurrentGame();
                if (game && game.cleanup) game.cleanup();

                if (!Object.hasOwn(GAMES, e.target.value)) return;
                gameState.currentGame = e.target.value;
                selectionStore.settings.lastGame = gameState.currentGame;
                selectionStore.save();
                setControlsOpen(false, true);
                // Drop focus so typed note letters don't jump the dropdown
                gameSelect.blur();

                const newGame = getCurrentGame();
                if (newGame && newGame.renderTitlePage) {
                    newGame.renderTitlePage();
                }
            });
        }

        // Tap anywhere in the game content (outside designated controls) to
        // advance once the current question has been answered. Replaces the old
        // per-game "Next" button.
        const content = document.getElementById('game-content');
        const tapSurface = document.getElementById('games-panel');
        if (content && tapSurface) {
            // Capture the NEXT click before answer widgets can consume it.
            // Readiness is checked before the current click reaches its answer
            // handler, so answering cannot also skip to the next question.
            tapSurface.addEventListener('click', (e) => {
                if (!isAwaitingAdvance() || Blackout.isActive()) return;
                const modal = document.getElementById('game-settings-modal');
                if (modal && getComputedStyle(modal).display !== 'none') return;
                if (e.target.closest('button, select, input, label, a, [data-free-rotation]')) return;
                e.stopPropagation();
                tryAdvance();
            }, true);
        }
    }

    // Initialize when DOM is ready. The readyState check matters: top-level
    // await in the module graph (progressions.json fetch) can suspend module
    // evaluation past DOMContentLoaded.
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initEventListeners);
    } else {
        initEventListeners();
    }

    return {
        handleInstrument: event => {
            if (!gameState.active) return 'Choose Games and start an exercise.';
            const modal = document.getElementById('game-settings-modal');
            if (modal && getComputedStyle(modal).display !== 'none') return 'Close game settings to answer.';
            const game = getCurrentGame();
            const navigation = instrumentAdvance(event, () => tryAdvance() || game?.advanceInstrument?.() === true, () => {
                if(!game?.repeatQuestion)return false;
                game.repeatQuestion();return true;
            });
            if(navigation==='repeated')return 'Question repeated.';
            if(navigation==='repeat-unavailable')return 'This game has no audio question to repeat.';
            if (navigation === 'advanced') return 'Next question. Play your answer when ready.';
            if (navigation === 'not-ready') return 'Answer the current question first.';
            if (navigation === 'ignored-position') return 'Play a fresh note to answer the new question.';
            if (isAwaitingAdvance()) return 'Answered. Play any note again to continue, or press Next question.';
            if (game?.handleInstrument) {
                const response=game.handleInstrument(event);
                if(gameState.soundEnabled && isAwaitingAdvance())playSuccess();
                return response || 'Instrument answer received.';
            }
            if (event.type === 'note' && game?.handleNoteKey) {
                game.handleNoteKey(event.midi % 12);
                if(gameState.soundEnabled && isAwaitingAdvance())playSuccess();
                return 'Played note submitted. Mute briefly before repeating the same note.';
            }
            return 'Play a single note to answer.';
        },
        configureVoiceLeading: value => { HearPlay.configure(value); FretboardDrills.configure(value); VoiceLeading.configure(value); NearestNote.configure(value); NoteInBox.configure(value); NoteOnString.configure(value); },
        activate,
        deactivate,
        getState: () => ({ ...gameState }),
        setPreviousMode: (mode) => { gameState.previousMode = mode; },
        markReady
    };
})();
