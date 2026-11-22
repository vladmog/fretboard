import {registerCircleLayout,renderCircleLayoutSetting,circleSlot} from './circle-layout.js';
import {retireQuestionView} from './question-view.js';
import {renderChordSizes,chordSizeName,selectedChordSize} from './scale-chord-settings.js';
import { readGameSettings, writeGameSettings } from './settings-context.js';
import { beginObservedRound } from './round-observer.js';
import { attachRotatableCross } from './rotatable-cross.js';
import { TRIAD_SCALES, scaleChordQuestions, scaleChordDegree, scaleChordName, scaleChordMIDIs } from '../core/scale-chord-questions.js';
import { routeNextRound } from './round-routing.js';
import { relativeIntervalQuestion } from '../core/relative-interval-question.js';
import { needsSpellingRetry } from './note-spelling.js';
import { renderAnnouncementOrder } from './interval-announcement-settings.js';
import { currentMagsafeProfile, magsafeCircleSize, alignMagsafeCircle } from '../core/magsafe-layout.js';
/**
 * Interval Training Game
 * Chromatic circle quiz for identifying intervals from root notes
 * Registered in games/framework.js
 */

import * as MusicTheory from '../core/music-theory.js';
import * as Sound from '../core/sound.js';
import * as WeightedSelection from '../core/weighted-selection.js';
import * as GameSession from './session.js';
import * as Voice from './voice.js';
import { createIntervalVoice } from './interval-voice.js';
import { createIntervalPrompts } from './interval-prompts.js';
import { shuffleArray, accuracyToColor, reactionTimeToColor, formatTime, snapRoundCount, ROUND_OPTIONS, roundOptionLabel, totalRoundsFor, roundCounterText, logQuestionTime } from './game-utils.js';

function createIntervalTrainingGame(config) {
    'use strict';

    const STORAGE_KEY_SETTINGS = config.settingsKey;
    const STORAGE_KEY_STATS = config.statsKey;
    const STATS_PREFIX = config.statsPrefix || '';
    const GAME_TITLE = config.title || 'Interval Training';

    // Interval labels for semitones 0-24
    const SIMPLE_LABELS = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];
    const COMPOUND_LABELS = ['8ve', 'b9', '9', 'b10', '10', '11', '#11', '12', 'b13', '13', 'b14', '14', '15'];

    const LONG_NAMES = [
        'Unison', 'Minor 2nd', 'Major 2nd', 'Minor 3rd', 'Major 3rd',
        'Perfect 4th', 'Tritone', 'Perfect 5th', 'Minor 6th', 'Major 6th',
        'Minor 7th', 'Major 7th', 'Octave', 'Minor 9th', 'Major 9th',
        'Minor 10th', 'Major 10th', 'Perfect 11th', 'Augmented 11th',
        'Perfect 12th', 'Minor 13th', 'Major 13th', 'Minor 14th', 'Major 14th',
        'Double Octave'
    ];

    const SYMBOL_NAMES = [
        'P1', 'm2', 'M2', 'm3', 'M3', 'P4', 'TT', 'P5', 'm6', 'M6', 'm7', 'M7',
        'P8', 'm9', 'M9', 'm10', 'M10', 'P11', 'A11', 'P12', 'm13', 'M13', 'm14', 'M14', 'P15'
    ];

    const ALL_ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

    const GAME_OCTAVE = 4;

    function getNoteOctave(noteIndex, rootIndex) {
        return (noteIndex < rootIndex) ? GAME_OCTAVE + 1 : GAME_OCTAVE;
    }

    const VALID_GAME_MODES = ['root-to-interval', 'interval-to-root', 'interval-to-interval', 'scale-builder', 'chord-builder'];

    const ALL_SCALE_TYPES = config.scaleChords ? TRIAD_SCALES : Object.keys(MusicTheory.SCALES);
    const ALL_CHORD_TYPES = Object.keys(MusicTheory.CHORD_TYPES);

    // Game settings (persisted)
    let settings = {
        gameMode: config.scaleChords ? 'chord-builder' : 'root-to-interval',
        roundCount: 0,
        enabledIntervals: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        enabledRoots: [...ALL_ROOTS],
        notationStyle: 'short',
        showColors: true,
        showLabels: true,
        showIntervalLabels: false,
        sayRootFirst: false,
        strictAccidentals: false,
        romanDegrees: false,
        showReferenceCross: false,
        freeReferenceCross: false,
        highlightScaleNotes: false,
        relativeToPreviousAnswer: false,
        enabledScales: [...ALL_SCALE_TYPES],
        chordSizes: [3],
        chordSize: null,
        enabledChords: [...ALL_CHORD_TYPES]
    };

    // Game runtime state
    let gameState = {
        activeMode: 'root-to-interval',
        currentRound: 0,
        totalRounds: 0,
        currentRoot: null,
        previousAnswer: null,
        currentRootIndex: 0,
        currentSemitone: 0,
        correctCount: 0,
        answered: false,
        inputLocked: false,   // true during a builder's wrong-answer flash
        circleApi: null,
        givenNoteIndex: 0,
        givenSemitone: 0,
        targetSemitone: 0,
        currentScaleType: null,
        scaleNotes: [],
        scaleDegrees: [],
        currentChordType: null,
        chordNotes: [],
        chordIntervals: [],
        currentDegreeIndex: 0,
        hadMistake: false,
        questionStartTime: 0,
        questionTimes: [],
        questionQueue: [],
        lastDrawnItem: null,
        showHint: false
    };

    const { questionSpeech, playRoundStartSounds } = createIntervalPrompts(gameState, LONG_NAMES, GAME_OCTAVE, getNoteOctave, () => settings.sayRootFirst === true);
    const voiceInput = createIntervalVoice({ getState: () => gameState, question: questionSpeech,
        submit: handleNoteClick, strictAccidentals: () => settings.strictAccidentals === true, next: nextQuestion, restart: () => { commitSessionStats(); startGame(); }, roundSounds: playRoundStartSounds });

    // Stats
    let stats = {};

    // ---- Settings persistence ----

    function loadSettings() {
        try {
            const saved = readGameSettings(STORAGE_KEY_SETTINGS);
            if (saved) {
                const parsed = JSON.parse(saved);
                settings = { ...settings, ...parsed };
                // Snap roundCount to nearest valid option
                settings.roundCount = snapRoundCount(settings.roundCount);
                if (!VALID_GAME_MODES.includes(settings.gameMode)) {
                    settings.gameMode = 'root-to-interval';
                }
            }
            if (config.scaleChords) {
                settings.gameMode = 'chord-builder';
                settings.chordSize=selectedChordSize(settings);
                settings.chordSizes=[settings.chordSize];
            }
        } catch (e) {
            console.error('Failed to load interval training settings:', e);
        }
    }

    function saveSettings() {
        try {
            writeGameSettings(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
        } catch (e) {
            console.error('Failed to save interval training settings:', e);
        }
    }

    // ---- Stats persistence ----

    function loadStats() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY_STATS);
            if (saved) {
                stats = JSON.parse(saved);
            }
        } catch (e) {
            console.error('Failed to load game stats:', e);
            stats = {};
        }
    }

    function saveStats() {
        try {
            localStorage.setItem(STORAGE_KEY_STATS, JSON.stringify(stats));
        } catch (e) {
            console.error('Failed to save game stats:', e);
        }
    }

    function setCenterColumns(textEl1, items1, textEl2, items2, center, size) {
        textEl1.textContent = '';
        textEl2.textContent = '';

        var count = items1.length;
        if (count === 0) return;

        var spacing = size * 0.06;
        var totalWidth = spacing * (count - 1);
        var startX = center - totalWidth / 2;

        for (var i = 0; i < count; i++) {
            var x = count === 1 ? center : startX + spacing * i;

            var tspan1 = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
            tspan1.setAttribute('x', x);
            tspan1.textContent = items1[i];
            textEl1.appendChild(tspan1);

            if (items2 && items2[i] !== undefined) {
                var tspan2 = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
                tspan2.setAttribute('x', x);
                tspan2.textContent = items2[i];
                textEl2.appendChild(tspan2);
            }
        }
    }

    function updateBuilderCenterText() {
        const mode = gameState.activeMode;
        if (mode !== 'scale-builder' && mode !== 'chord-builder') return;

        const api = gameState.circleApi;
        if (!api) return;

        const rootText = api.questionGroup.querySelector('.question-root');
        const notesText = api.questionGroup.querySelector('.question-notes');
        if (!rootText || !notesText) return;

        const allIntervals = mode === 'scale-builder' ? gameState.scaleDegrees : gameState.chordIntervals;
        const allNoteIndices = mode === 'scale-builder' ? gameState.scaleNotes : gameState.chordNotes;
        const useFlats = MusicTheory.shouldUseFlats(gameState.currentRoot);
        const idx = gameState.currentDegreeIndex;

        if (!gameState.showHint && idx === 0) {
            rootText.textContent = '';
            notesText.textContent = '';
            return;
        }

        if (gameState.showHint) {
            var intervals = allIntervals.slice();
            var notes = allNoteIndices.slice(0, idx).map(function(ni) {
                return getBuilderNoteName(ni);
            });
            // Pad notes with empty placeholders for remaining positions
            while (notes.length < allIntervals.length) {
                notes.push('');
            }
            setCenterColumns(rootText, intervals, notesText, notes, api.center, api.size);
        } else {
            var intervals = allIntervals.slice(0, idx);
            var notes = allNoteIndices.slice(0, idx).map(function(ni) {
                return getBuilderNoteName(ni);
            });
            setCenterColumns(rootText, intervals, notesText, notes, api.center, api.size);
        }
    }

    function getStatsKey() {
        if(config.scaleChords && selectedChordSize(settings)>3)return STATS_PREFIX+'chord-builder-'+selectedChordSize(settings);
        if (gameState.activeMode === 'root-to-interval') return STATS_PREFIX + 'interval-training';
        if (gameState.activeMode === 'scale-builder') return STATS_PREFIX + 'scale-builder';
        if (gameState.activeMode === 'chord-builder') return STATS_PREFIX + 'chord-builder';
        return STATS_PREFIX + gameState.activeMode;
    }

    function recordStat(root, semitone, isCorrect) {
        const key = getStatsKey();
        if (!stats[key]) {
            stats[key] = {};
        }
        if (!stats[key][root]) {
            stats[key][root] = {};
        }
        if (!stats[key][root][semitone]) {
            stats[key][root][semitone] = { tested: 0, correct: 0 };
        }
        stats[key][root][semitone].tested++;
        if (isCorrect) {
            stats[key][root][semitone].correct++;
        }
        saveStats();
    }

    function commitSessionStats() {
        loadStats();
        const key = getStatsKey();
        if (!stats[key]) stats[key] = {};
        gameState.questionTimes.forEach(q => {
            const column = q.type !== undefined ? q.type : q.semitone;
            if (!stats[key][q.root]) stats[key][q.root] = {};
            if (!stats[key][q.root][column]) {
                stats[key][q.root][column] = { tested: 0, correct: 0, totalTimeMs: 0, timedCount: 0 };
            }
            const entry = stats[key][q.root][column];
            entry.tested++;
            if (q.correct) entry.correct++;
            entry.totalTimeMs = (entry.totalTimeMs || 0) + q.timeMs;
            entry.timedCount = (entry.timedCount || 0) + 1;
        });
        saveStats();
    }

    // ---- Interval name formatting ----

    function formatIntervalName(semitone, style) {
        if (style === 'long') return LONG_NAMES[semitone] || '';
        if (style === 'symbol') return SYMBOL_NAMES[semitone] || '';
        // short
        if (semitone < 12) return SIMPLE_LABELS[semitone];
        return COMPOUND_LABELS[semitone - 12] || '';
    }

    function getIntervalLabel(semitone) {
        if (semitone < 12) return SIMPLE_LABELS[semitone];
        return COMPOUND_LABELS[semitone - 12] || '';
    }

    // ---- Helper functions ----

    function getBuilderNoteName(noteIndex) {
        if(gameState.scaleChordQuestion){
            const note=gameState.scaleChordQuestion.notes.find(n=>MusicTheory.getNoteIndex(n)===noteIndex);
            if(note)return note;
        }
        if (gameState.activeMode === 'chord-builder') {
            const chord = MusicTheory.buildChord(gameState.currentRoot, gameState.currentChordType);
            const spelling = chord.noteSpelling[noteIndex];
            if (spelling) return spelling;
        }
        if (gameState.activeMode === 'scale-builder') {
            const scale = MusicTheory.buildScale(gameState.currentRoot, gameState.currentScaleType);
            if (scale.noteSpelling[noteIndex]) return scale.noteSpelling[noteIndex];
        }
        return MusicTheory.getNoteName(noteIndex, MusicTheory.shouldUseFlats(gameState.currentRoot));
    }

    function getDisplayNoteName(noteIndex) {
        if (MusicTheory.isAccidentalNote(noteIndex)) {
            const sharp = MusicTheory.CHROMATIC_NOTES[noteIndex];
            const flat = MusicTheory.FLAT_NOTES[noteIndex];
            return sharp + '/' + flat;
        }
        return MusicTheory.CHROMATIC_NOTES[noteIndex];
    }

    function showScaleChordHeading(text, api) {
        const q = gameState.scaleChordQuestion;
        text.textContent = `${q.scaleRoot} ${MusicTheory.SCALES[q.scaleType].name} · ${scaleChordDegree(q, settings.romanDegrees)}${q.chordSize>3?' · '+chordSizeName(q.chordSize):''}`;
        text.setAttribute('font-size', api.size * 0.045);
        text.setAttribute('y', api.center - api.size * (gameState.answered ? 0.14 : 0.06));
        if (gameState.answered) {
            const chord = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
            chord.setAttribute('x', api.center);
            chord.setAttribute('dy', api.size * 0.065);
            chord.textContent = gameState.currentRoot + ' ' + (gameState.scaleChordQuestion ? scaleChordName(gameState.scaleChordQuestion) : MusicTheory.CHORD_TYPES[gameState.currentChordType].name);
            text.appendChild(chord);
        }
    }

    function updateQuestionText() {
        const api = gameState.circleApi;
        if (!api) return;

        const intervalText = api.questionGroup.querySelector('.question-interval');
        const rootText = api.questionGroup.querySelector('.question-root');
        const notesText = api.questionGroup.querySelector('.question-notes');
        if (!intervalText || !rootText) return;

        const mode = gameState.activeMode;
        if (mode === 'root-to-interval') {
            intervalText.textContent = formatIntervalName(gameState.currentSemitone, settings.notationStyle);
            rootText.textContent = 'from ' + gameState.currentRoot;
            if (notesText) notesText.textContent = '';
        } else if (mode === 'interval-to-root') {
            intervalText.textContent = getDisplayNoteName(gameState.givenNoteIndex);
            rootText.textContent = 'is the ' + formatIntervalName(gameState.givenSemitone, settings.notationStyle);
            if (notesText) notesText.textContent = '';
        } else if (mode === 'interval-to-interval') {
            intervalText.textContent = getDisplayNoteName(gameState.givenNoteIndex) + ' is the ' + formatIntervalName(gameState.givenSemitone, settings.notationStyle);
            rootText.textContent = 'find the ' + formatIntervalName(gameState.targetSemitone, settings.notationStyle);
            if (notesText) notesText.textContent = '';
        } else if (mode === 'scale-builder') {
            const scaleName = MusicTheory.SCALES[gameState.currentScaleType].name;
            const center = api.center;
            const s = api.size;
            intervalText.textContent = gameState.currentRoot + ' ' + scaleName;
            intervalText.setAttribute('y', center - s * 0.06);
            if (gameState.scaleChordQuestion) showScaleChordHeading(intervalText, api);
            rootText.textContent = '';
            rootText.setAttribute('y', center + s * 0.005);
            if (notesText) {
                notesText.textContent = '';
                notesText.setAttribute('y', center + s * 0.06);
            }
        } else if (mode === 'chord-builder') {
            const chordName = (gameState.scaleChordQuestion ? scaleChordName(gameState.scaleChordQuestion) : MusicTheory.CHORD_TYPES[gameState.currentChordType].name);
            const center = api.center;
            const s = api.size;
            const q = gameState.scaleChordQuestion;
            intervalText.textContent = q ? `${q.scaleRoot} ${MusicTheory.SCALES[q.scaleType].name} · ${scaleChordDegree(q, settings.romanDegrees)}${q.chordSize>3?' · '+chordSizeName(q.chordSize):''}` : gameState.currentRoot + ' ' + chordName;
            if (q) intervalText.setAttribute('font-size', s * 0.045);
            intervalText.setAttribute('y', center - s * 0.06);
            if (gameState.scaleChordQuestion) showScaleChordHeading(intervalText, api);
            rootText.textContent = '';
            rootText.setAttribute('y', center + s * 0.005);
            if (notesText) {
                notesText.textContent = '';
                notesText.setAttribute('y', center + s * 0.06);
            }
        }
    }

    function getRecordSemitone() {
        if (gameState.activeMode === 'interval-to-root') return gameState.givenSemitone;
        if (gameState.activeMode === 'interval-to-interval') return gameState.targetSemitone;
        return gameState.currentSemitone;
    }

    // ---- Apply settings to current round without re-render ----

    function updateReferenceCross() {
        const api = gameState.circleApi, q = gameState.scaleChordQuestion;
        if (!api || !q) return;
        if (!api.referenceCross) api.referenceCross = attachRotatableCross(api.svg, api.size, () => {
            if (!GameSession.isAwaitingAdvance()) return false;
            GameSession.setAwaitingAdvance(false); nextQuestion(); return true;
        });
        api.referenceCross.update(settings.showReferenceCross, settings.freeReferenceCross, circleSlot(MusicTheory.getNoteIndex(q.scaleRoot),settings));
    }

    function paintScaleChordCircle() {
        const api = gameState.circleApi, q = gameState.scaleChordQuestion;
        if (!api || !q) return;
        updateReferenceCross();
        const scale = MusicTheory.buildScale(q.scaleRoot, q.scaleType);
        const chosen = gameState.chordNotes.slice(0, gameState.currentDegreeIndex);
        for (const group of api.noteGroups) {
            const pitch = Number(group.getAttribute('data-note-index'));
            const degree = scale.noteToDegree[pitch];
            const circle = group.querySelector('circle');
            const text = group.querySelector('text');
            const il = group.querySelector('.interval-label');
            let colors = {fill: pitch % 2 === 0 ? '#000' : '#777', border: '#777', text: '#fff'};
            if (settings.highlightScaleNotes) {
                colors = !degree ? {fill:'#ddd',border:'#bbb',text:'#777'}
                    : settings.showColors ? MusicTheory.getIntervalColor(degree)
                    : {fill:'#000',border:'#000',text:'#fff'};
                if (degree === '1' && settings.showColors) colors = {...colors,fill:'#000',text:'#fff'};
            } else if (settings.showColors) {
                const semitone = (pitch - MusicTheory.getNoteIndex(q.scaleRoot) + 12) % 12;
                colors = MusicTheory.getIntervalColor(SIMPLE_LABELS[semitone]);
            }
            if (chosen.includes(pitch) && degree) {
                const chordDegree = gameState.chordIntervals[gameState.chordNotes.indexOf(pitch)];
                const chordColors = MusicTheory.getIntervalColor(SIMPLE_LABELS[(pitch-gameState.currentRootIndex+12)%12]);
                const scaleColors = MusicTheory.getIntervalColor(degree);
                colors = {
                    fill: chordDegree === '1' ? '#000' : chordColors.fill,
                    text: chordDegree === '1' ? '#fff' : chordColors.text,
                    border: scaleColors.border
                };
            }
            circle.setAttribute('fill', colors.fill);
            circle.setAttribute('stroke', colors.border);
            circle.setAttribute('stroke-width', chosen.includes(pitch) ? 5 : degree && settings.highlightScaleNotes ? 3 : 2);
            group.setAttribute('opacity','1');
            text.setAttribute('fill',colors.text);
            text.setAttribute('visibility',settings.showLabels || chosen.includes(pitch) ? 'visible' : 'hidden');
            if (degree) text.textContent = scale.noteSpelling[pitch];
            if (il) {
                il.textContent = degree || '';
                il.setAttribute('visibility',settings.showIntervalLabels || chosen.includes(pitch) ? 'visible' : 'hidden');
            }
        }
    }

    function applySettingsToCurrentRound() {
        if (config.scaleChords) { paintScaleChordCircle(); updateQuestionText(); updateBuilderCenterText(); return; }
        const api = gameState.circleApi;
        if (!api) return;

        const mode = gameState.activeMode;

        if (mode === 'scale-builder' || mode === 'chord-builder') {
            const activeNotes = mode === 'scale-builder' ? gameState.scaleNotes : gameState.chordNotes;
            api.noteGroups.forEach(g => {
                const noteIndex = parseInt(g.getAttribute('data-note-index'));
                // Preserve already-highlighted correct notes
                const isHighlighted = noteIndex < activeNotes.length &&
                    gameState.currentDegreeIndex > 0 &&
                    activeNotes.slice(0, gameState.currentDegreeIndex).includes(noteIndex);
                if (!isHighlighted) {
                    const fill = noteIndex % 2 === 0 ? '#000' : '#777';
                    const circle = g.querySelector('circle');
                    const text = g.querySelector('text');
                    circle.setAttribute('fill', fill);
                    circle.setAttribute('stroke', fill);
                    text.setAttribute('fill', '#fff');
                    text.setAttribute('visibility', settings.showLabels ? 'visible' : 'hidden');
                }
                const ilText = g.querySelector('.interval-label');
                if (ilText) {
                    ilText.setAttribute('visibility',
                        (settings.showLabels && settings.showIntervalLabels) ? 'visible' : 'hidden');
                }
            });
            updateQuestionText();
            return;
        }

        const useNeutralColors = mode !== 'root-to-interval' && !settings.showColors;

        // Update circle colors
        api.noteGroups.forEach(g => {
            const noteIndex = parseInt(g.getAttribute('data-note-index'));
            const semitone = parseInt(g.getAttribute('data-semitone'));
            let colors;
            if (useNeutralColors || !settings.showColors) {
                const fill = noteIndex % 2 === 0 ? '#000' : '#777';
                colors = { fill, border: fill, text: '#fff' };
            } else {
                const intervalLabel = SIMPLE_LABELS[semitone];
                colors = MusicTheory.getIntervalColor(intervalLabel);
            }
            const circle = g.querySelector('circle');
            const text = g.querySelector('text');
            circle.setAttribute('fill', colors.fill);
            circle.setAttribute('stroke', colors.border);
            text.setAttribute('fill', colors.text);
            text.setAttribute('visibility', settings.showLabels ? 'visible' : 'hidden');
            const ilText = g.querySelector('.interval-label');
            if (ilText) {
                ilText.setAttribute('visibility',
                    (settings.showLabels && settings.showIntervalLabels) ? 'visible' : 'hidden');
            }
        });

        // Update question text
        updateQuestionText();
    }

    // ---- Marker note text helper ----

    function setMarkerNoteText(textEl, noteIndex, x, y, markerRadius) {
        textEl.textContent = '';
        if (gameState.activeMode === 'chord-builder' &&
            MusicTheory.buildChord(gameState.currentRoot, gameState.currentChordType).noteSpelling[noteIndex]) {
            textEl.setAttribute('font-size', markerRadius * 0.9);
            textEl.textContent = getBuilderNoteName(noteIndex);
            return;
        }
        if (MusicTheory.isAccidentalNote(noteIndex)) {
            const svgNS = 'http://www.w3.org/2000/svg';
            const sharp = MusicTheory.CHROMATIC_NOTES[noteIndex];
            const flat = MusicTheory.FLAT_NOTES[noteIndex];
            const fontSize = markerRadius * 0.65;
            textEl.setAttribute('font-size', fontSize);
            const lineHeight = fontSize * 1.15;
            const t1 = document.createElementNS(svgNS, 'tspan');
            t1.setAttribute('x', x);
            t1.setAttribute('y', y - lineHeight / 2);
            t1.setAttribute('dominant-baseline', 'central');
            t1.textContent = sharp;
            const t2 = document.createElementNS(svgNS, 'tspan');
            t2.setAttribute('x', x);
            t2.setAttribute('y', y + lineHeight / 2);
            t2.setAttribute('dominant-baseline', 'central');
            t2.textContent = flat;
            textEl.appendChild(t1);
            textEl.appendChild(t2);
        } else {
            textEl.setAttribute('font-size', markerRadius * 0.9);
            textEl.textContent = MusicTheory.CHROMATIC_NOTES[noteIndex];
        }
    }

    // ---- Chromatic circle renderer ----

    function renderChromaticCircle(container, root, onNoteClick, options) {
        options = options || {};
        const rootIndex = MusicTheory.getNoteIndex(root);
        const useFlats = MusicTheory.shouldUseFlats(root);

        // Size: fit viewport minus space for controls
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const maxSize = Math.min(vw, vh - 200) * 0.85;
        const profile = currentMagsafeProfile();
        const size = profile ? magsafeCircleSize(profile, 0.38) : Math.max(maxSize, 250);
        alignMagsafeCircle(container, 0.38);

        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
        svg.setAttribute('width', size);
        svg.setAttribute('height', size);
        svg.style.maxWidth = '100%';
        svg.style.maxHeight = '100%';
        svg.style.display = 'block';
        svg.style.margin = '0 auto';

        const center = size / 2;
        const radius = size * 0.38;
        const markerRadius = size * 0.06;
        const noteGroups = [];

        // 12 notes arranged clockwise, C at 12 o'clock
        for (let i = 0; i < 12; i++) {
            // Angle: 0 degrees = top (12 o'clock), clockwise
            const angle = (i * 30 - 90) * (Math.PI / 180);
            const x = center + radius * Math.cos(angle);
            const y = center + radius * Math.sin(angle);

            // Semitone distance from root
            const semitone = ((i - rootIndex) + 12) % 12;
            const intervalLabel = SIMPLE_LABELS[semitone];

            // Get colors from music theory
            let colors;
            if (options.neutralColors || !settings.showColors) {
                const fill = i % 2 === 0 ? '#000' : '#777';
                colors = { fill, border: fill, text: '#fff' };
            } else {
                colors = MusicTheory.getIntervalColor(intervalLabel);
            }

            const g = document.createElementNS(svgNS, 'g');
            g.setAttribute('data-note-index', i);
            g.setAttribute('data-semitone', semitone);
            g.style.cursor = 'pointer';
            g.style.transition = 'opacity 0.5s ease-out';

            const circle = document.createElementNS(svgNS, 'circle');
            circle.setAttribute('cx', x);
            circle.setAttribute('cy', y);
            circle.setAttribute('r', markerRadius);
            circle.setAttribute('fill', colors.fill);
            circle.setAttribute('stroke', colors.border);
            let strokeWidth = 2;
            if (options.highlightNoteIndex !== undefined && i === options.highlightNoteIndex) {
                strokeWidth = 4;
            } else if (!options.neutralColors && semitone === 0) {
                strokeWidth = 3;
            }
            circle.setAttribute('stroke-width', strokeWidth);

            const text = document.createElementNS(svgNS, 'text');
            text.setAttribute('x', x);
            text.setAttribute('y', y);
            text.setAttribute('text-anchor', 'middle');
            text.setAttribute('dominant-baseline', 'central');
            text.setAttribute('fill', colors.text);
            text.setAttribute('font-family', "'Helvetica Neue', Helvetica, Arial, sans-serif");
            text.setAttribute('font-weight', '700');
            setMarkerNoteText(text, i, x, y, markerRadius);
            const forceShow = options.forceShowLabelIndex !== undefined && i === options.forceShowLabelIndex;
            if (!settings.showLabels && !forceShow) text.setAttribute('visibility', 'hidden');

            // Interval label positioned outside the marker
            const ilRadius = radius + markerRadius + size * 0.03;
            const ilX = center + ilRadius * Math.cos(angle);
            const ilY = center + ilRadius * Math.sin(angle);
            const ilText = document.createElementNS(svgNS, 'text');
            ilText.setAttribute('class', 'interval-label');
            ilText.setAttribute('x', ilX);
            ilText.setAttribute('y', ilY);
            ilText.setAttribute('text-anchor', 'middle');
            ilText.setAttribute('dominant-baseline', 'central');
            ilText.setAttribute('font-size', markerRadius * 0.65);
            ilText.setAttribute('font-weight', '600');
            ilText.setAttribute('font-family', "'Helvetica Neue', Helvetica, Arial, sans-serif");
            ilText.setAttribute('fill', '#000');
            ilText.textContent = intervalLabel;
            if (!(settings.showLabels && settings.showIntervalLabels)) {
                ilText.setAttribute('visibility', 'hidden');
            }

            g.appendChild(circle);
            g.appendChild(text);
            g.appendChild(ilText);

            g.addEventListener('click', () => {
                onNoteClick(i, semitone);
            });

            svg.appendChild(g);
            noteGroups.push(g);
        }

        // Center question text group
        const questionGroup = document.createElementNS(svgNS, 'g');

        const questionLine1 = document.createElementNS(svgNS, 'text');
        questionLine1.setAttribute('x', center);
        questionLine1.setAttribute('y', center - size * 0.04);
        questionLine1.setAttribute('text-anchor', 'middle');
        questionLine1.setAttribute('dominant-baseline', 'central');
        questionLine1.setAttribute('font-size', size * 0.06);
        questionLine1.setAttribute('font-family', "'Helvetica Neue', Helvetica, Arial, sans-serif");
        questionLine1.setAttribute('font-weight', '700');
        questionLine1.setAttribute('fill', '#000');
        questionLine1.setAttribute('class', 'question-interval');

        const questionLine2 = document.createElementNS(svgNS, 'text');
        questionLine2.setAttribute('x', center);
        questionLine2.setAttribute('y', center + size * 0.04);
        questionLine2.setAttribute('text-anchor', 'middle');
        questionLine2.setAttribute('dominant-baseline', 'central');
        questionLine2.setAttribute('font-size', size * 0.035);
        questionLine2.setAttribute('font-family', "'Helvetica Neue', Helvetica, Arial, sans-serif");
        questionLine2.setAttribute('font-weight', '400');
        questionLine2.setAttribute('fill', '#666');
        questionLine2.setAttribute('class', 'question-root');

        const questionLine3 = document.createElementNS(svgNS, 'text');
        questionLine3.setAttribute('x', center);
        questionLine3.setAttribute('y', center + size * 0.09);
        questionLine3.setAttribute('text-anchor', 'middle');
        questionLine3.setAttribute('dominant-baseline', 'central');
        questionLine3.setAttribute('font-size', size * 0.035);
        questionLine3.setAttribute('font-family', "'Helvetica Neue', Helvetica, Arial, sans-serif");
        questionLine3.setAttribute('font-weight', '400');
        questionLine3.setAttribute('fill', '#666');
        questionLine3.setAttribute('class', 'question-notes');

        questionGroup.appendChild(questionLine1);
        questionGroup.appendChild(questionLine2);
        questionGroup.appendChild(questionLine3);
        svg.appendChild(questionGroup);

        container.appendChild(svg);

        registerCircleLayout(svg,noteGroups,center,settings);
        return { noteGroups, questionGroup, svg, center, size };
    }

    // ---- Title Page ----

    function renderTitlePage() {
        voiceInput.stop();
        loadStats();
        const content = document.getElementById('game-content');
        if (!content) return;

        content.innerHTML = '';

        const wrapper = document.createElement('div');
        wrapper.className = 'game-title-page';

        const title = document.createElement('h1');
        title.className = 'game-title';
        title.textContent = GAME_TITLE;
        wrapper.appendChild(title);

        const explanation = document.createElement('p');
        explanation.className = 'game-explanation';
        const modeDescriptions = {
            'root-to-interval': 'You\'ll be given a root note and an interval \u2014 click the correct note on the circle.',
            'interval-to-root': 'You\'ll be given a note and its interval from an unknown root \u2014 click the root note on the circle.',
            'interval-to-interval': 'You\'ll be given a note with its interval and a target interval \u2014 find the note that matches the target interval.',
            'scale-builder': 'You\'ll be given a scale \u2014 click the notes on the chromatic circle in order, from root to the last degree.',
            'chord-builder': 'You\'ll be given a chord \u2014 click the notes on the chromatic circle in order, from root through each chord tone.'
        };
        explanation.textContent = 'Train your ear and theory knowledge by identifying intervals on the chromatic circle. ' + modeDescriptions[settings.gameMode];
        if (config.scaleChords) explanation.textContent = globalThis.webkit?.messageHandlers?.instrument
            ? 'Build the requested chord on the given scale degree. Play its notes in stacked-thirds order, one at a time in any octave, or tap the circle. After completing the chord, play a fresh note to advance.'
            : 'Build the requested chord on the given scale degree. Enter its notes in stacked-thirds order on the circle.';
        wrapper.appendChild(explanation);

        gameState.activeMode = settings.gameMode;

        const statsContainer = document.createElement('div');
        statsContainer.id = 'game-stats-container';
        renderStats(statsContainer);
        wrapper.appendChild(statsContainer);

        const startBtn = document.createElement('button');
        startBtn.className = 'game-start-btn';
        startBtn.textContent = 'Start';
        startBtn.addEventListener('click', () => {
            if (validateSettings()) {
                startGame();
            }
        });
        wrapper.appendChild(startBtn);

        content.appendChild(wrapper);
    }

    function validateSettings() {
        if (settings.gameMode === 'scale-builder' || config.scaleChords) {
            if (settings.enabledScales.length === 0) {
                alert('Please enable at least one scale type in settings.');
                return false;
            }
            if (settings.enabledRoots.length === 0) {
                alert('Please enable at least one root note in settings.');
                return false;
            }
            return true;
        }
        if (settings.gameMode === 'chord-builder') {
            if (settings.enabledChords.length === 0) {
                alert('Please enable at least one chord type in settings.');
                return false;
            }
            if (settings.enabledRoots.length === 0) {
                alert('Please enable at least one root note in settings.');
                return false;
            }
            return true;
        }
        if (settings.enabledIntervals.length === 0) {
            alert('Please enable at least one interval in settings.');
            return false;
        }
        if (settings.enabledRoots.length === 0) {
            alert('Please enable at least one root note in settings.');
            return false;
        }
        if (settings.gameMode === 'interval-to-interval') {
            const distinctPositions = new Set(settings.enabledIntervals.map(i => i % 12));
            if (distinctPositions.size < 2) {
                alert('Interval \u2192 Interval mode requires at least 2 intervals that land on different circle positions.');
                return false;
            }
        }
        return true;
    }

    // ---- Settings Modal ----

    function renderSettings(modalBody) {
        modalBody.innerHTML = '';
        renderCircleLayoutSetting(modalBody,settings,saveSettings,updateReferenceCross);
        renderAnnouncementOrder(modalBody, settings, saveSettings);
        const strictLabel=document.createElement('label');strictLabel.className='game-setting-label';
        const strictToggle=document.createElement('input');strictToggle.type='checkbox';strictToggle.checked=settings.strictAccidentals===true;
        strictToggle.addEventListener('change',()=>{settings.strictAccidentals=strictToggle.checked;saveSettings();});
        strictLabel.append(strictToggle,' Strict accidentals');modalBody.append(strictLabel);
        const strictHint=document.createElement('p');strictHint.className='settings-hint';
        strictHint.textContent='Keyboard and spoken answers must use the expected spelling. A right pitch with another spelling gets a neutral retry cue, without a score penalty. Circle taps and instrument pitches remain pitch-only. Tritone prompts allow either spelling.';
        modalBody.append(strictHint);

        if (config.scaleChords) {
            renderChordSizes(modalBody,settings,()=>{saveSettings();gameState.questionQueue=[];if(gameState.circleApi?.svg.isConnected)startGame();});
            const group = document.createElement('label');
            group.className = 'game-setting-group';
            const crossLabel = document.createElement('label');
            crossLabel.className = 'game-setting-label';
            const crossToggle = document.createElement('input');
            crossToggle.type = 'checkbox'; crossToggle.checked = settings.showReferenceCross;
            const crossMode = document.createElement('select');
            crossMode.className = 'game-setting-select';
            for (const [value, text] of [['root','Follow scale root'],['free','Start at C · drag to rotate']]) {
                const option = document.createElement('option'); option.value=value;option.textContent=text;crossMode.append(option);
            }
            crossMode.value=settings.freeReferenceCross?'free':'root';crossMode.hidden=!settings.showReferenceCross;
            crossToggle.addEventListener('change',()=>{settings.showReferenceCross=crossToggle.checked;crossMode.hidden=!crossToggle.checked;saveSettings();updateReferenceCross();});
            crossMode.addEventListener('change',()=>{settings.freeReferenceCross=crossMode.value==='free';saveSettings();updateReferenceCross();});
            crossLabel.append(crossToggle,' Show reference cross');modalBody.append(crossLabel,crossMode);
            group.textContent = 'Degree display';
            const select = document.createElement('select');
            select.className = 'game-setting-select';
            for (const [value, text] of [['number', 'Number (hide chord quality)'], ['roman', 'Roman numeral (show chord quality)']]) {
                const option = document.createElement('option');
                option.value = value; option.textContent = text; select.append(option);
            }
            select.value = settings.romanDegrees ? 'roman' : 'number';
            select.addEventListener('change', () => {
                settings.romanDegrees = select.value === 'roman';
                saveSettings(); applySettingsToCurrentRound();
            });
            group.append(select); modalBody.append(group);
            const highlight = document.createElement('label');
            highlight.className = 'game-setting-label';
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox'; checkbox.checked = settings.highlightScaleNotes;
            checkbox.addEventListener('change', () => {
                settings.highlightScaleNotes = checkbox.checked;
                saveSettings(); applySettingsToCurrentRound();
            });
            highlight.append(checkbox, ' Highlight scale notes'); modalBody.append(highlight);
        }


        // Game Mode
        const modeGroup = document.createElement('div');
        modeGroup.className = 'game-setting-group';
        const modeLabel = document.createElement('label');
        modeLabel.textContent = 'Game Mode';
        modeLabel.className = 'game-setting-label';
        const modeSelect = document.createElement('select');
        modeSelect.className = 'game-setting-select';
        [
            { value: 'root-to-interval', text: 'Root \u2192 Interval' },
            { value: 'interval-to-root', text: 'Interval \u2192 Root' },
            { value: 'interval-to-interval', text: 'Interval \u2192 Interval' },
            { value: 'scale-builder', text: 'Scale Builder' },
            { value: 'chord-builder', text: 'Chord Builder' }
        ].forEach(opt => {
            const option = document.createElement('option');
            option.value = opt.value;
            option.textContent = opt.text;
            if (opt.value === settings.gameMode) option.selected = true;
            modeSelect.appendChild(option);
        });
        modeSelect.addEventListener('change', () => {
            settings.gameMode = modeSelect.value;
            saveSettings();
            renderSettings(modalBody);
            renderTitlePage();
        });
        modeGroup.appendChild(modeLabel);
        modeGroup.appendChild(modeSelect);
        if (!config.scaleChords) modalBody.appendChild(modeGroup);

        if (!settings.gameMode.endsWith('-builder')) {
            const group = document.createElement('div');
            group.className = 'game-setting-group';
            const label = document.createElement('label');
            label.className = 'game-setting-label';
            const toggle = document.createElement('input');
            toggle.type = 'checkbox';
            toggle.checked = settings.relativeToPreviousAnswer === true;
            toggle.addEventListener('change', () => {
                settings.relativeToPreviousAnswer = toggle.checked;
                saveSettings();
                updateRootAvailability();
            });
            label.append(toggle, ' Relative to previous answer');
            const hint = document.createElement('p');
            hint.className = 'settings-hint';
            hint.textContent = 'Each correct answer becomes the next given note. Root choices apply to the first question only.';
            group.append(label, hint);
            modalBody.appendChild(group);
        }




        // Notation style (hidden in scale-builder mode)
        if (settings.gameMode !== 'scale-builder' && settings.gameMode !== 'chord-builder') {
            const notationGroup = document.createElement('div');
            notationGroup.className = 'game-setting-group';
            const notationLabel = document.createElement('label');
            notationLabel.textContent = 'Notation';
            notationLabel.className = 'game-setting-label';
            const notationSelect = document.createElement('select');
            notationSelect.className = 'game-setting-select';
            [
                { value: 'short', text: 'Short (b3)' },
                { value: 'long', text: 'Long (Minor 3rd)' },
                { value: 'symbol', text: 'Symbol (m3)' }
            ].forEach(opt => {
                const option = document.createElement('option');
                option.value = opt.value;
                option.textContent = opt.text;
                if (opt.value === settings.notationStyle) option.selected = true;
                notationSelect.appendChild(option);
            });
            notationSelect.addEventListener('change', () => {
                settings.notationStyle = notationSelect.value;
                saveSettings();
                applySettingsToCurrentRound();
            });
            notationGroup.appendChild(notationLabel);
            notationGroup.appendChild(notationSelect);
            modalBody.appendChild(notationGroup);
        }

        // Colors toggle
        const colorsGroup = document.createElement('div');
        colorsGroup.className = 'game-setting-group';
        const colorsLabel = document.createElement('label');
        colorsLabel.textContent = 'Colors';
        colorsLabel.className = 'game-setting-label';
        const colorsSelect = document.createElement('select');
        colorsSelect.className = 'game-setting-select';
        [
            { value: 'on', text: 'On' },
            { value: 'off', text: 'Off' }
        ].forEach(opt => {
            const option = document.createElement('option');
            option.value = opt.value;
            option.textContent = opt.text;
            if ((opt.value === 'on') === settings.showColors) option.selected = true;
            colorsSelect.appendChild(option);
        });
        colorsSelect.addEventListener('change', () => {
            settings.showColors = colorsSelect.value === 'on';
            saveSettings();
            applySettingsToCurrentRound();
        });
        colorsGroup.appendChild(colorsLabel);
        colorsGroup.appendChild(colorsSelect);
        modalBody.appendChild(colorsGroup);

        // Labels toggle
        const labelsGroup = document.createElement('div');
        labelsGroup.className = 'game-setting-group';
        const labelsLabel = document.createElement('label');
        labelsLabel.textContent = 'Labels';
        labelsLabel.className = 'game-setting-label';
        const labelsSelect = document.createElement('select');
        labelsSelect.className = 'game-setting-select';
        [
            { value: 'on', text: 'On' },
            { value: 'off', text: 'Off' }
        ].forEach(opt => {
            const option = document.createElement('option');
            option.value = opt.value;
            option.textContent = opt.text;
            if ((opt.value === 'on') === settings.showLabels) option.selected = true;
            labelsSelect.appendChild(option);
        });
        let ilSelect = null;
        labelsSelect.addEventListener('change', () => {
            settings.showLabels = labelsSelect.value === 'on';
            if (!settings.showLabels && !config.scaleChords) {
                settings.showIntervalLabels = false;
                if (ilSelect) ilSelect.value = 'off';
            }
            saveSettings();
            applySettingsToCurrentRound();
        });
        labelsGroup.appendChild(labelsLabel);
        labelsGroup.appendChild(labelsSelect);
        modalBody.appendChild(labelsGroup);

        // Interval Labels toggle
        const ilGroup = document.createElement('div');
        ilGroup.className = 'game-setting-group';
        const ilLabel = document.createElement('label');
        ilLabel.textContent = 'Interval Labels';
        ilLabel.className = 'game-setting-label';
        ilSelect = document.createElement('select');
        ilSelect.className = 'game-setting-select';
        [
            { value: 'on', text: 'On' },
            { value: 'off', text: 'Off' }
        ].forEach(opt => {
            const option = document.createElement('option');
            option.value = opt.value;
            option.textContent = opt.text;
            if ((opt.value === 'on') === settings.showIntervalLabels) option.selected = true;
            ilSelect.appendChild(option);
        });
        ilSelect.addEventListener('change', () => {
            settings.showIntervalLabels = ilSelect.value === 'on';
            saveSettings();
            applySettingsToCurrentRound();
        });
        ilGroup.appendChild(ilLabel);
        ilGroup.appendChild(ilSelect);
        modalBody.appendChild(ilGroup);

        if (settings.gameMode === 'chord-builder' && !config.scaleChords) {
            // Chord type checkboxes
            const chordGroup = document.createElement('div');
            chordGroup.className = 'game-setting-group';
            const chordHeader = document.createElement('div');
            chordHeader.className = 'game-setting-header';
            const chordLabel = document.createElement('label');
            chordLabel.textContent = 'Chord Types';
            chordLabel.className = 'game-setting-label';
            chordHeader.appendChild(chordLabel);

            const chordBtns = document.createElement('div');
            chordBtns.className = 'game-setting-btns';
            const selectAllChords = document.createElement('button');
            selectAllChords.textContent = 'All';
            selectAllChords.className = 'game-setting-btn';
            const deselectAllChords = document.createElement('button');
            deselectAllChords.textContent = 'None';
            deselectAllChords.className = 'game-setting-btn';
            chordBtns.appendChild(selectAllChords);
            chordBtns.appendChild(deselectAllChords);
            chordHeader.appendChild(chordBtns);
            chordGroup.appendChild(chordHeader);

            const chordChecks = document.createElement('div');
            chordChecks.className = 'game-setting-checks';

            const chordCheckboxes = [];
            ALL_CHORD_TYPES.forEach(key => {
                const label = document.createElement('label');
                label.className = 'game-setting-check-label';
                const cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.checked = settings.enabledChords.includes(key);
                cb.addEventListener('change', () => {
                    if (cb.checked) {
                        if (!settings.enabledChords.includes(key)) {
                            settings.enabledChords.push(key);
                        }
                    } else {
                        settings.enabledChords = settings.enabledChords.filter(v => v !== key);
                    }
                    saveSettings();
                });
                chordCheckboxes.push(cb);
                const span = document.createElement('span');
                span.textContent = MusicTheory.CHORD_TYPES[key].name;
                label.appendChild(cb);
                label.appendChild(span);
                chordChecks.appendChild(label);
            });

            selectAllChords.addEventListener('click', () => {
                settings.enabledChords = [...ALL_CHORD_TYPES];
                chordCheckboxes.forEach(cb => cb.checked = true);
                saveSettings();
            });
            deselectAllChords.addEventListener('click', () => {
                settings.enabledChords = [];
                chordCheckboxes.forEach(cb => cb.checked = false);
                saveSettings();
            });

            chordGroup.appendChild(chordChecks);
            modalBody.appendChild(chordGroup);
        } else if (settings.gameMode === 'scale-builder' || config.scaleChords) {
            // Scale type checkboxes
            const scaleGroup = document.createElement('div');
            scaleGroup.className = 'game-setting-group';
            const scaleHeader = document.createElement('div');
            scaleHeader.className = 'game-setting-header';
            const scaleLabel = document.createElement('label');
            scaleLabel.textContent = config.scaleChords ? 'Scales and modes' : 'Scale Types';
            scaleLabel.className = 'game-setting-label';
            scaleHeader.appendChild(scaleLabel);

            const scaleBtns = document.createElement('div');
            scaleBtns.className = 'game-setting-btns';
            const selectAllScales = document.createElement('button');
            selectAllScales.textContent = 'All';
            selectAllScales.className = 'game-setting-btn';
            const deselectAllScales = document.createElement('button');
            deselectAllScales.textContent = 'None';
            deselectAllScales.className = 'game-setting-btn';
            scaleBtns.appendChild(selectAllScales);
            scaleBtns.appendChild(deselectAllScales);
            scaleHeader.appendChild(scaleBtns);
            scaleGroup.appendChild(scaleHeader);

            const scaleChecks = document.createElement('div');
            scaleChecks.className = 'game-setting-checks';

            const scaleCheckboxes = [];
            ALL_SCALE_TYPES.forEach(key => {
                const label = document.createElement('label');
                label.className = 'game-setting-check-label';
                const cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.checked = settings.enabledScales.includes(key);
                cb.addEventListener('change', () => {
                    if (cb.checked) {
                        if (!settings.enabledScales.includes(key)) {
                            settings.enabledScales.push(key);
                        }
                    } else {
                        settings.enabledScales = settings.enabledScales.filter(v => v !== key);
                    }
                    saveSettings();
                });
                scaleCheckboxes.push(cb);
                const span = document.createElement('span');
                span.textContent = MusicTheory.SCALES[key].name;
                label.appendChild(cb);
                label.appendChild(span);
                scaleChecks.appendChild(label);
            });

            selectAllScales.addEventListener('click', () => {
                settings.enabledScales = [...ALL_SCALE_TYPES];
                scaleCheckboxes.forEach(cb => cb.checked = true);
                saveSettings();
            });
            deselectAllScales.addEventListener('click', () => {
                settings.enabledScales = [];
                scaleCheckboxes.forEach(cb => cb.checked = false);
                saveSettings();
            });

            scaleGroup.appendChild(scaleChecks);
            modalBody.appendChild(scaleGroup);
        } else {
            // Interval checkboxes
            const intervalGroup = document.createElement('div');
            intervalGroup.className = 'game-setting-group';
            const intervalHeader = document.createElement('div');
            intervalHeader.className = 'game-setting-header';
            const intervalLabel = document.createElement('label');
            intervalLabel.textContent = 'Intervals';
            intervalLabel.className = 'game-setting-label';
            intervalHeader.appendChild(intervalLabel);

            const intervalBtns = document.createElement('div');
            intervalBtns.className = 'game-setting-btns';
            const selectAllInt = document.createElement('button');
            selectAllInt.textContent = 'All';
            selectAllInt.className = 'game-setting-btn';
            const deselectAllInt = document.createElement('button');
            deselectAllInt.textContent = 'None';
            deselectAllInt.className = 'game-setting-btn';
            intervalBtns.appendChild(selectAllInt);
            intervalBtns.appendChild(deselectAllInt);
            intervalHeader.appendChild(intervalBtns);
            intervalGroup.appendChild(intervalHeader);

            const intervalChecks = document.createElement('div');
            intervalChecks.className = 'game-setting-checks';

            const intervalCheckboxes = [];
            for (let s = 0; s <= 24; s++) {
                const label = document.createElement('label');
                label.className = 'game-setting-check-label';
                const cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.checked = settings.enabledIntervals.includes(s);
                cb.addEventListener('change', () => {
                    if (cb.checked) {
                        if (!settings.enabledIntervals.includes(s)) {
                            settings.enabledIntervals.push(s);
                        }
                    } else {
                        settings.enabledIntervals = settings.enabledIntervals.filter(v => v !== s);
                    }
                    saveSettings();
                });
                intervalCheckboxes.push(cb);
                const span = document.createElement('span');
                span.textContent = getIntervalLabel(s);
                label.appendChild(cb);
                label.appendChild(span);
                intervalChecks.appendChild(label);
            }

            selectAllInt.addEventListener('click', () => {
                settings.enabledIntervals = Array.from({ length: 25 }, (_, i) => i);
                intervalCheckboxes.forEach(cb => cb.checked = true);
                saveSettings();
            });
            deselectAllInt.addEventListener('click', () => {
                settings.enabledIntervals = [];
                intervalCheckboxes.forEach(cb => cb.checked = false);
                saveSettings();
            });

            intervalGroup.appendChild(intervalChecks);
            modalBody.appendChild(intervalGroup);
        }

        // Root note checkboxes
        const rootGroup = document.createElement('div');
        rootGroup.className = 'game-setting-group';
        const rootHeader = document.createElement('div');
        rootHeader.className = 'game-setting-header';
        const rootLabel = document.createElement('label');
        rootLabel.textContent = 'Root Notes';
        rootLabel.className = 'game-setting-label';
        rootHeader.appendChild(rootLabel);

        const rootBtns = document.createElement('div');
        rootBtns.className = 'game-setting-btns';
        const selectAllRoot = document.createElement('button');
        selectAllRoot.textContent = 'All';
        selectAllRoot.className = 'game-setting-btn';
        const deselectAllRoot = document.createElement('button');
        deselectAllRoot.textContent = 'None';
        deselectAllRoot.className = 'game-setting-btn';
        rootBtns.appendChild(selectAllRoot);
        rootBtns.appendChild(deselectAllRoot);
        rootHeader.appendChild(rootBtns);
        rootGroup.appendChild(rootHeader);

        const rootChecks = document.createElement('div');
        rootChecks.className = 'game-setting-checks';

        const rootCheckboxes = [];
        ALL_ROOTS.forEach(note => {
            const label = document.createElement('label');
            label.className = 'game-setting-check-label';
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.checked = settings.enabledRoots.includes(note);
            cb.addEventListener('change', () => {
                if (cb.checked) {
                    if (!settings.enabledRoots.includes(note)) {
                        settings.enabledRoots.push(note);
                    }
                } else {
                    settings.enabledRoots = settings.enabledRoots.filter(v => v !== note);
                }
                saveSettings();
            });
            rootCheckboxes.push(cb);
            const span = document.createElement('span');
            span.textContent = note;
            label.appendChild(cb);
            label.appendChild(span);
            rootChecks.appendChild(label);
        });

        selectAllRoot.addEventListener('click', () => {
            settings.enabledRoots = [...ALL_ROOTS];
            rootCheckboxes.forEach(cb => cb.checked = true);
            saveSettings();
        });
        deselectAllRoot.addEventListener('click', () => {
            settings.enabledRoots = [];
            rootCheckboxes.forEach(cb => cb.checked = false);
            saveSettings();
        });

        rootGroup.appendChild(rootChecks);
        const rootHint=document.createElement('p');
        rootHint.className='settings-hint';
        rootHint.textContent='Disabled while Relative to previous answer is on: each answer sets the next starting note.';
        rootGroup.appendChild(rootHint);
        function updateRootAvailability(){
            const disabled=settings.relativeToPreviousAnswer===true&&!settings.gameMode.endsWith('-builder');
            rootCheckboxes.forEach(cb=>cb.disabled=disabled);
            selectAllRoot.disabled=disabled;deselectAllRoot.disabled=disabled;
            rootChecks.style.opacity=disabled?'0.45':'';
            rootHint.hidden=!disabled;
        }
        updateRootAvailability();
        modalBody.appendChild(rootGroup);

        // Clear stats button
        const clearGroup = document.createElement('div');
        clearGroup.className = 'game-setting-group';
        const clearBtn = document.createElement('button');
        clearBtn.className = 'game-start-btn';
        clearBtn.style.fontSize = '0.625rem';
        clearBtn.style.padding = '0.5rem 1rem';
        clearBtn.style.background = '#fff';
        clearBtn.style.color = '#000';
        clearBtn.textContent = 'Clear Stats';
        clearBtn.addEventListener('click', () => {
            const key = getStatsKey();
            const modeNames = {
                'interval-training': 'Root \u2192 Interval',
                'interval-to-root': 'Interval \u2192 Root',
                'interval-to-interval': 'Interval \u2192 Interval',
                'scale-builder': 'Scale Builder',
                'chord-builder': 'Chord Builder'
            };
            if (confirm('Clear stats for ' + modeNames[key] + ' mode?')) {
                delete stats[key];
                saveStats();
            }
        });
        clearGroup.appendChild(clearBtn);
        modalBody.appendChild(clearGroup);
    }

    // ---- Game Logic ----

    function buildQuestionPool(mode) {
        if (config.scaleChords) return scaleChordQuestions(settings.enabledRoots, settings.enabledScales, selectedChordSize(settings));
        const pool = [];
        if (mode === 'scale-builder') {
            for (const root of settings.enabledRoots) {
                for (const scaleType of settings.enabledScales) {
                    pool.push({ root, scaleType });
                }
            }
        } else if (mode === 'chord-builder') {
            for (const root of settings.enabledRoots) {
                for (const chordType of settings.enabledChords) {
                    pool.push({ root, chordType });
                }
            }
        } else if (mode === 'interval-to-interval') {
            for (const root of settings.enabledRoots) {
                for (const givenSemitone of settings.enabledIntervals) {
                    const givenPos = givenSemitone % 12;
                    const candidates = settings.enabledIntervals.filter(i => i % 12 !== givenPos);
                    for (const targetSemitone of candidates) {
                        pool.push({ root, givenSemitone, targetSemitone });
                    }
                }
            }
        } else {
            // root-to-interval and interval-to-root
            for (const root of settings.enabledRoots) {
                for (const semitone of settings.enabledIntervals) {
                    pool.push({ root, semitone });
                }
            }
        }
        return pool;
    }

    function questionsEqual(a, b) {
        return JSON.stringify(a) === JSON.stringify(b);
    }

    function getColumnForItem(item) {
        const mode = gameState.activeMode;
        if (mode === 'scale-builder') return item.scaleType;
        if (mode === 'chord-builder') return item.chordType;
        if (mode === 'interval-to-interval') return item.targetSemitone;
        return item.semitone;
    }

    function fillQuestionQueue() {
        const pool = buildQuestionPool(gameState.activeMode);
        loadStats();
        const key = getStatsKey();
        const statsData = stats[key] || {};
        gameState.questionQueue = WeightedSelection.buildWeightedQueue(
            pool, statsData, getColumnForItem, gameState.lastDrawnItem, questionsEqual
        );
    }

    function startGame() {
        gameState.currentRound = 0;
        gameState.previousAnswer = null;
        gameState.totalRounds = totalRoundsFor(settings.roundCount);
        gameState.correctCount = 0;
        gameState.questionTimes = [];
        gameState.activeMode = settings.gameMode;
        gameState.questionQueue = [];
        gameState.lastDrawnItem = null;
        gameState.showHint = false;
        fillQuestionQueue();
        nextQuestion();
    }

    function nextQuestion() {
        if (routeNextRound()) return;
        gameState.currentRound++;
        gameState.answered = false;
        gameState.inputLocked = false;

        if (gameState.currentRound > gameState.totalRounds) {
            showResults();
            return;
        }

        // Draw next question from shuffle bag
        if (gameState.questionQueue.length === 0) {
            fillQuestionQueue();
        }
        const drawn = gameState.questionQueue.shift();
        const q = relativeIntervalQuestion(drawn, gameState.activeMode,
            settings.relativeToPreviousAnswer === true ? gameState.previousAnswer : null,
            ALL_ROOTS);
        gameState.lastDrawnItem = q;

        gameState.scaleChordQuestion = config.scaleChords ? q : null;
        gameState.currentRoot = q.root;
        gameState.currentRootIndex = MusicTheory.getNoteIndex(q.root);

        const mode = gameState.activeMode;

        if (mode === 'scale-builder') {
            gameState.currentScaleType = q.scaleType;
            const scale = MusicTheory.buildScale(q.root, q.scaleType);
            const scaleFormula = MusicTheory.SCALES[q.scaleType];
            gameState.scaleNotes = scaleFormula.intervals.map(interval =>
                (gameState.currentRootIndex + MusicTheory.INTERVALS[interval]) % 12
            );
            gameState.scaleDegrees = scale.degrees;
            gameState.currentDegreeIndex = 0;
            gameState.hadMistake = false;
        } else if (mode === 'chord-builder') {
            gameState.currentChordType = q.chordType;
            const chordFormula = MusicTheory.CHORD_TYPES[q.chordType];
            gameState.chordNotes = config.scaleChords ? q.notes.map(MusicTheory.getNoteIndex) : chordFormula.intervals.map(interval =>
                (gameState.currentRootIndex + MusicTheory.INTERVALS[interval]) % 12
            );
            gameState.chordIntervals = config.scaleChords ? q.intervals : chordFormula.intervals;
            gameState.currentDegreeIndex = 0;
            gameState.hadMistake = false;
        } else if (mode === 'interval-to-interval') {
            gameState.hadMistake = false;
            gameState.givenSemitone = q.givenSemitone;
            gameState.givenNoteIndex = (gameState.currentRootIndex + q.givenSemitone) % 12;
            gameState.targetSemitone = q.targetSemitone;
            gameState.currentSemitone = q.givenSemitone;
        } else {
            // root-to-interval and interval-to-root
            gameState.hadMistake = false;
            gameState.currentSemitone = q.semitone;

            if (mode === 'interval-to-root') {
                gameState.givenSemitone = q.semitone;
                gameState.givenNoteIndex = (gameState.currentRootIndex + q.semitone) % 12;
            }
        }

        renderGameView();
    }

    function renderGameView() {
        const content = document.getElementById('game-content');
        if (!content) return;

        retireQuestionView(content, gameState.circleApi);
        gameState.circleApi = null;

        const wrapper = document.createElement('div');
        wrapper.className = 'game-play-area';

        // Top row: hint toggle (builder only) | round counter | spacer
        const topRow = document.createElement('div');
        topRow.className = 'game-top-row';

        const mode = gameState.activeMode;
        const isBuilder = mode === 'scale-builder' || mode === 'chord-builder';

        if (isBuilder) {
            const hintToggle = document.createElement('label');
            hintToggle.className = 'toggle-label game-hint-toggle';
            if (gameState.showHint) hintToggle.classList.add('checked');
            const hintInput = document.createElement('input');
            hintInput.type = 'checkbox';
            hintInput.checked = gameState.showHint;
            hintInput.addEventListener('change', function() {
                gameState.showHint = hintInput.checked;
                hintToggle.classList.toggle('checked', gameState.showHint);
                updateBuilderCenterText();
            });
            const hintText = document.createElement('span');
            hintText.className = 'toggle-text';
            hintText.textContent = 'hint';
            hintToggle.appendChild(hintInput);
            hintToggle.appendChild(hintText);
            topRow.appendChild(hintToggle);
        } else {
            const spacerLeft = document.createElement('div');
            spacerLeft.className = 'game-hint-spacer';
            topRow.appendChild(spacerLeft);
        }

        const counter = document.createElement('div');
        counter.className = 'game-round-counter';
        counter.textContent = roundCounterText(gameState.currentRound, gameState.totalRounds);
        topRow.appendChild(counter);

        const spacerRight = document.createElement('div');
        spacerRight.className = 'game-hint-spacer';
        topRow.appendChild(spacerRight);

        wrapper.appendChild(topRow);

        // Circle container
        const circleContainer = document.createElement('div');
        circleContainer.className = 'game-circle-container';

        const circleOptions = {};
        if (isBuilder) {
            circleOptions.neutralColors = !settings.showColors;
        } else if (mode !== 'root-to-interval') {
            circleOptions.neutralColors = !settings.showColors;
            circleOptions.highlightNoteIndex = gameState.givenNoteIndex;
            if (settings.showLabels) {
                circleOptions.forceShowLabelIndex = gameState.givenNoteIndex;
            }
        }

        gameState.circleApi = renderChromaticCircle(
            circleContainer,
            gameState.currentRoot,
            handleNoteClick,
            circleOptions
        );

        paintScaleChordCircle();

        // Set question text
        updateQuestionText();
        updateBuilderCenterText();

        wrapper.appendChild(circleContainer);

        voiceInput.mount(wrapper);
        content.appendChild(wrapper);

        gameState.questionStartTime = performance.now();
        beginObservedRound();

        // Tapping the question text repeats the voice announcement
        gameState.circleApi.questionGroup.addEventListener('click', () => {
            if (!gameState.answered) {
                if (voiceInput.enabled) voiceInput.announce();
                else Voice.repeat();
            }
        });

        // Announce the question (if voice is on), then play round-start sounds
        voiceInput.announce();
    }

    // Enter key: re-announce the question and replay its round-start sounds
    function repeatQuestion() {
        const api = gameState.circleApi;
        if (!api || !api.svg.isConnected) return;
        voiceInput.announce();
    }

    let instrumentAnswer=false;
    // Keyboard note input (games/note-keyboard.js via the framework)
    function handleNoteKey(noteIndex, spelling) {
        const api = gameState.circleApi;
        if (!api || !api.svg.isConnected || gameState.answered) return;
        if (gameState.inputLocked) return;
        handleNoteClick(noteIndex, (noteIndex - gameState.currentRootIndex + 12) % 12,spelling);
    }

    function handleNoteClick(noteIndex, semitone, spelling) {
        if(gameState.answered||gameState.inputLocked)return;
        if(settings.strictAccidentals&&needsSpellingRetry(gameState,noteIndex,spelling)){
            voiceInput.retrySpelling();
            return;
        }
        updateQuestionText();
        if(instrumentAnswer)processNoteClick(noteIndex,semitone);
        else voiceInput.answer(noteIndex, () => processNoteClick(noteIndex, semitone));
    }

    function processNoteClick(noteIndex, semitone) {
        if (gameState.answered || gameState.inputLocked) return;

        const mode = gameState.activeMode;

        if (mode === 'scale-builder') {
            const expectedIndex = gameState.scaleNotes[gameState.currentDegreeIndex];
            if (noteIndex === expectedIndex) {
                handleScaleCorrectStep(noteIndex);
            } else {
                handleScaleWrongStep(noteIndex);
            }
            return;
        }

        if (mode === 'chord-builder') {
            const expectedIndex = gameState.chordNotes[gameState.currentDegreeIndex];
            if (noteIndex === expectedIndex) {
                handleChordCorrectStep(noteIndex);
            } else {
                handleChordWrongStep(noteIndex);
            }
            return;
        }

        let correctNoteIndex;
        if (mode === 'interval-to-root') {
            correctNoteIndex = gameState.currentRootIndex;
        } else if (mode === 'interval-to-interval') {
            correctNoteIndex = (gameState.currentRootIndex + gameState.targetSemitone) % 12;
        } else {
            correctNoteIndex = (gameState.currentRootIndex + gameState.currentSemitone) % 12;
        }

        if (noteIndex === correctNoteIndex) {
            handleCorrectAnswer(noteIndex);
        } else {
            handleWrongAnswer(noteIndex, semitone);
        }
    }

    function handleWrongAnswer(clickedNoteIndex, clickedSemitone) {
        gameState.hadMistake = true;

        // Wrong-answer buzz
        const gamesState = GameSession.getState();
        if (gamesState && gamesState.soundEnabled && (!voiceInput.enabled || instrumentAnswer)) Sound.playError();

        // Flash red
        const api = gameState.circleApi;
        if (api) {
            const group = api.noteGroups.find(g =>
                parseInt(g.getAttribute('data-note-index')) === clickedNoteIndex
            );
            if (group) {
                const circle = group.querySelector('circle');
                const origFill = circle.getAttribute('fill');
                const origStroke = circle.getAttribute('stroke');
                circle.setAttribute('fill', '#FF0000');
                circle.setAttribute('stroke', '#CC0000');
                setTimeout(() => {
                    circle.setAttribute('fill', origFill);
                    circle.setAttribute('stroke', origStroke);
                }, 400);
            }
        }
    }

    function handleCorrectAnswer(noteIndex) {
        gameState.previousAnswer = noteIndex;
        gameState.answered = true;
        if (!gameState.hadMistake) {
            gameState.correctCount++;
        }

        // Capture timing
        const elapsed = performance.now() - gameState.questionStartTime;
        logQuestionTime(gameState, {
            root: gameState.currentRoot,
            semitone: getRecordSemitone(),
            timeMs: Math.round(elapsed),
            correct: !gameState.hadMistake
        }, commitSessionStats);

        const api = gameState.circleApi;
        if (api) {
            const mode = gameState.activeMode;
            const rootIndex = gameState.currentRootIndex;

            // Determine which note indices to keep visible
            const keepVisible = new Set();
            if (mode === 'root-to-interval') {
                const correctNoteIndex = (rootIndex + gameState.currentSemitone) % 12;
                keepVisible.add(rootIndex);
                keepVisible.add(correctNoteIndex);
            } else if (mode === 'interval-to-root') {
                keepVisible.add(rootIndex);
                keepVisible.add(gameState.givenNoteIndex);
            } else if (mode === 'interval-to-interval') {
                const answerIndex = (rootIndex + gameState.targetSemitone) % 12;
                keepVisible.add(rootIndex);
                keepVisible.add(gameState.givenNoteIndex);
                keepVisible.add(answerIndex);
            }

            // Fade out non-kept notes
            api.noteGroups.forEach(g => {
                const idx = parseInt(g.getAttribute('data-note-index'));
                if (!keepVisible.has(idx)) {
                    g.style.opacity = '0.1';
                    const ilText = g.querySelector('.interval-label');
                    if (ilText) ilText.setAttribute('visibility', 'hidden');
                }
            });

            // Reveal labels and optionally apply interval colors on kept notes
            api.noteGroups.forEach(g => {
                const idx = parseInt(g.getAttribute('data-note-index'));
                if (keepVisible.has(idx)) {
                    const text = g.querySelector('text');
                    if (text) text.setAttribute('visibility', 'visible');
                    // Always show interval colors on correct answer, regardless of toggle
                    const sem = ((idx - rootIndex) + 12) % 12;
                    const intervalLabel = SIMPLE_LABELS[sem];
                    const colors = MusicTheory.getIntervalColor(intervalLabel);
                    const circle = g.querySelector('circle');
                    circle.setAttribute('fill', colors.fill);
                    circle.setAttribute('stroke', colors.border);
                    text.setAttribute('fill', colors.text);
                    const ilText = g.querySelector('.interval-label');
                    if (ilText && settings.showIntervalLabels) {
                        ilText.setAttribute('visibility', 'visible');
                    }
                }
            });

            // Update center text based on mode
            const intervalText = api.questionGroup.querySelector('.question-interval');
            const rootText = api.questionGroup.querySelector('.question-root');

            if (mode === 'root-to-interval') {
                const targetIndex = (rootIndex + gameState.currentSemitone) % 12;
                const targetDisplay = getDisplayNoteName(targetIndex);
                if (rootText) {
                    rootText.textContent = 'from ' + gameState.currentRoot + ' is ' + targetDisplay;
                }
            } else if (mode === 'interval-to-root') {
                if (rootText) {
                    rootText.textContent = 'root is ' + gameState.currentRoot;
                }
            } else if (mode === 'interval-to-interval') {
                const answerIndex = (rootIndex + gameState.targetSemitone) % 12;
                const answerDisplay = getDisplayNoteName(answerIndex);
                if (intervalText) {
                    intervalText.textContent = formatIntervalName(gameState.targetSemitone, settings.notationStyle) + ' is ' + answerDisplay;
                }
                if (rootText) {
                    rootText.textContent = 'root is ' + gameState.currentRoot;
                }
            }

            // Sound
            const gamesState2 = GameSession.getState();
            if (gamesState2 && gamesState2.soundEnabled && !voiceInput.enabled) {
                if (mode === 'root-to-interval') {
                    const targetIndex = (rootIndex + gameState.currentSemitone) % 12;
                    const targetNote = MusicTheory.getNoteName(targetIndex, MusicTheory.shouldUseFlats(gameState.currentRoot));
                    Sound.playNote(targetNote, getNoteOctave(targetIndex, gameState.currentRootIndex));
                    setTimeout(() => {
                        Sound.playInterval(gameState.currentRoot, targetNote, gameState.currentSemitone, GAME_OCTAVE);
                    }, 250);
                } else if (mode === 'interval-to-root') {
                    Sound.playNote(gameState.currentRoot, GAME_OCTAVE);
                    const givenNoteName = MusicTheory.getNoteName(gameState.givenNoteIndex, false);
                    setTimeout(() => {
                        Sound.playInterval(gameState.currentRoot, givenNoteName, gameState.givenSemitone, GAME_OCTAVE);
                    }, 250);
                } else if (mode === 'interval-to-interval') {
                    const answerIndex = (rootIndex + gameState.targetSemitone) % 12;
                    const answerNote = MusicTheory.getNoteName(answerIndex, MusicTheory.shouldUseFlats(gameState.currentRoot));
                    Sound.playNote(answerNote, getNoteOctave(answerIndex, gameState.currentRootIndex));
                    setTimeout(() => {
                        Sound.playInterval(gameState.currentRoot, answerNote, gameState.targetSemitone, GAME_OCTAVE);
                    }, 250);
                }
            }

            GameSession.markReady();
        }
    }

    function handleScaleCorrectStep(noteIndex) {
        const api = gameState.circleApi;
        if (!api) return;

        // Play clicked note sound
        const gamesState = GameSession.getState();
        if (gamesState && gamesState.soundEnabled && !voiceInput.enabled) {
            const noteName = MusicTheory.getNoteName(noteIndex, MusicTheory.shouldUseFlats(gameState.currentRoot));
            Sound.playNote(noteName, getNoteOctave(noteIndex, gameState.currentRootIndex));
        }

        // Flash green
        const group = api.noteGroups.find(g =>
            parseInt(g.getAttribute('data-note-index')) === noteIndex
        );
        if (group) {
            const circle = group.querySelector('circle');
            const text = group.querySelector('text');
            circle.setAttribute('fill', '#00CC00');
            circle.setAttribute('stroke', '#009900');

            const degreeLabel = gameState.scaleDegrees[gameState.currentDegreeIndex];

            setTimeout(() => {
                if (gameState.circleApi !== api || !api.svg.isConnected) return;
                if (config.scaleChords) { if (gameState.circleApi === api) paintScaleChordCircle(); return; }
                // Always reveal interval color on correct answer
                const colors = MusicTheory.getIntervalColor(degreeLabel);
                circle.setAttribute('fill', colors.fill);
                circle.setAttribute('stroke', colors.border);
                text.setAttribute('fill', colors.text);
                // Always show note label
                text.setAttribute('visibility', 'visible');
                // Always show interval label
                const ilText = group.querySelector('.interval-label');
                if (ilText) {
                    ilText.setAttribute('visibility', 'visible');
                }
            }, 300);
        }

        gameState.currentDegreeIndex++;

        updateBuilderCenterText();

        if (gameState.currentDegreeIndex === gameState.scaleNotes.length) {
            handleScaleComplete();
        }
    }

    function handleScaleWrongStep(noteIndex) {
        const api = gameState.circleApi;
        if (!api) return;

        // Wrong-answer buzz; the sequence restarts from the root. Input is
        // locked during the red flash so fast typing can't land mid-reset.
        const gamesState = GameSession.getState();
        if (gamesState && gamesState.soundEnabled && (!voiceInput.enabled || instrumentAnswer)) Sound.playError();
        gameState.inputLocked = true;

        gameState.hadMistake = true;

        // Flash ALL 12 markers red
        const origColors = [];
        api.noteGroups.forEach(g => {
            const circle = g.querySelector('circle');
            origColors.push({
                fill: circle.getAttribute('fill'),
                stroke: circle.getAttribute('stroke')
            });
            circle.setAttribute('fill', '#FF0000');
            circle.setAttribute('stroke', '#CC0000');
        });

        setTimeout(() => {
                if (gameState.circleApi !== api || !api.svg.isConnected) return;
            // Restore all markers to appropriate colors
            api.noteGroups.forEach((g, i) => {
                const idx = parseInt(g.getAttribute('data-note-index'));
                const circle = g.querySelector('circle');
                const text = g.querySelector('text');
                if (settings.showColors) {
                    const sem = ((idx - gameState.currentRootIndex) + 12) % 12;
                    const intervalLabel = SIMPLE_LABELS[sem];
                    const colors = MusicTheory.getIntervalColor(intervalLabel);
                    circle.setAttribute('fill', colors.fill);
                    circle.setAttribute('stroke', colors.border);
                    text.setAttribute('fill', colors.text);
                } else {
                    const fill = idx % 2 === 0 ? '#000' : '#777';
                    circle.setAttribute('fill', fill);
                    circle.setAttribute('stroke', fill);
                    text.setAttribute('fill', '#fff');
                }
                text.setAttribute('visibility', settings.showLabels ? 'visible' : 'hidden');
                const ilText = g.querySelector('.interval-label');
                if (ilText) {
                    ilText.setAttribute('visibility',
                        (settings.showLabels && settings.showIntervalLabels) ? 'visible' : 'hidden');
                }
            });

            // Reset sequence
            gameState.currentDegreeIndex = 0;
            gameState.inputLocked = false;
            if (config.scaleChords) paintScaleChordCircle();

            updateBuilderCenterText();
        }, 400);
    }

    function handleScaleComplete() {
        gameState.answered = true;
        if (!gameState.hadMistake) {
            gameState.correctCount++;
        }

        // Capture timing
        const elapsed = performance.now() - gameState.questionStartTime;
        logQuestionTime(gameState, {
            root: gameState.currentRoot,
            type: gameState.currentScaleType,
            timeMs: Math.round(elapsed),
            correct: !gameState.hadMistake
        }, commitSessionStats);

        const api = gameState.circleApi;
        if (!api) return;

        const rootIndex = gameState.currentRootIndex;
        const scaleNoteSet = new Set(gameState.scaleNotes);

        // Fade out non-scale notes
        api.noteGroups.forEach(g => {
            const idx = parseInt(g.getAttribute('data-note-index'));
            if (!scaleNoteSet.has(idx)) {
                g.style.opacity = '0.1';
                const ilText = g.querySelector('.interval-label');
                if (ilText) ilText.setAttribute('visibility', 'hidden');
            }
        });

        // Ensure all scale notes show interval colors and visible labels
        api.noteGroups.forEach(g => {
            const idx = parseInt(g.getAttribute('data-note-index'));
            if (scaleNoteSet.has(idx)) {
                const text = g.querySelector('text');
                const circle = g.querySelector('circle');
                if (text) text.setAttribute('visibility', 'visible');
                const sem = ((idx - rootIndex) + 12) % 12;
                const intervalLabel = SIMPLE_LABELS[sem];
                const colors = MusicTheory.getIntervalColor(intervalLabel);
                circle.setAttribute('fill', colors.fill);
                circle.setAttribute('stroke', colors.border);
                text.setAttribute('fill', colors.text);
                const ilText = g.querySelector('.interval-label');
                if (ilText && settings.showIntervalLabels) {
                    ilText.setAttribute('visibility', 'visible');
                }
            }
        });

        // Update center text
        const useFlats = MusicTheory.shouldUseFlats(gameState.currentRoot);
        const intervalText = api.questionGroup.querySelector('.question-interval');
        const rootText = api.questionGroup.querySelector('.question-root');
        const notesText = api.questionGroup.querySelector('.question-notes');
        if (intervalText) {
            intervalText.textContent = gameState.currentRoot + ' ' + MusicTheory.SCALES[gameState.currentScaleType].name;
        }
        if (rootText && notesText) {
            var notes = gameState.scaleNotes.map(function(idx) {
                return MusicTheory.getNoteName(idx, useFlats);
            });
            setCenterColumns(rootText, gameState.scaleDegrees, notesText, notes, api.center, api.size);
        }

        // Arpeggiated playthrough
        const gamesState = GameSession.getState();
        const noteCount = gameState.scaleNotes.length;
        if (gamesState && gamesState.soundEnabled && !voiceInput.enabled) {
            gameState.scaleNotes.forEach((noteIdx, i) => {
                setTimeout(() => {
                    const noteName = MusicTheory.getNoteName(noteIdx, MusicTheory.shouldUseFlats(gameState.currentRoot));
                    Sound.playNote(noteName, getNoteOctave(noteIdx, gameState.currentRootIndex), 0.4);
                }, i * 200);
            });
        }

        GameSession.markReady();
    }

    function handleChordCorrectStep(noteIndex) {
        const api = gameState.circleApi;
        if (!api) return;

        const isLastStep = gameState.currentDegreeIndex === gameState.chordNotes.length - 1;

        // Play clicked note sound (skip on last step — chord plays on complete)
        if (!isLastStep) {
            const gamesState = GameSession.getState();
            if (gamesState && gamesState.soundEnabled && !voiceInput.enabled) {
                const noteName = MusicTheory.getNoteName(noteIndex, MusicTheory.shouldUseFlats(gameState.currentRoot));
                Sound.playNote(noteName, getNoteOctave(noteIndex, gameState.currentRootIndex));
            }
        }

        // Flash green
        const group = api.noteGroups.find(g =>
            parseInt(g.getAttribute('data-note-index')) === noteIndex
        );
        if (group) {
            const circle = group.querySelector('circle');
            const text = group.querySelector('text');
            circle.setAttribute('fill', '#00CC00');
            circle.setAttribute('stroke', '#009900');

            const degreeLabel = gameState.chordIntervals[gameState.currentDegreeIndex];

            setTimeout(() => {
                if (gameState.circleApi !== api || !api.svg.isConnected) return;
                if (config.scaleChords) { if (gameState.circleApi === api) paintScaleChordCircle(); return; }
                // Always reveal interval color on correct answer
                const colors = MusicTheory.getIntervalColor(degreeLabel);
                circle.setAttribute('fill', colors.fill);
                circle.setAttribute('stroke', colors.border);
                text.setAttribute('fill', colors.text);
                // Always show note label
                text.setAttribute('visibility', 'visible');
                // Always show interval label
                const ilText = group.querySelector('.interval-label');
                if (ilText) {
                    ilText.setAttribute('visibility', 'visible');
                }
            }, 300);
        }

        gameState.currentDegreeIndex++;

        updateBuilderCenterText();

        if (gameState.currentDegreeIndex === gameState.chordNotes.length) {
            handleChordComplete();
        }
    }

    function handleChordWrongStep(noteIndex) {
        const api = gameState.circleApi;
        if (!api) return;

        // Wrong-answer buzz; the sequence restarts from the root. Input is
        // locked during the red flash so fast typing can't land mid-reset.
        const gamesState = GameSession.getState();
        if (gamesState && gamesState.soundEnabled && (!voiceInput.enabled || instrumentAnswer)) Sound.playError();
        gameState.inputLocked = true;

        gameState.hadMistake = true;

        // Flash ALL 12 markers red
        api.noteGroups.forEach(g => {
            const circle = g.querySelector('circle');
            circle.setAttribute('fill', '#FF0000');
            circle.setAttribute('stroke', '#CC0000');
        });

        setTimeout(() => {
                if (gameState.circleApi !== api || !api.svg.isConnected) return;
            // Restore all markers to appropriate colors
            api.noteGroups.forEach(g => {
                const idx = parseInt(g.getAttribute('data-note-index'));
                const circle = g.querySelector('circle');
                const text = g.querySelector('text');
                if (settings.showColors) {
                    const sem = ((idx - gameState.currentRootIndex) + 12) % 12;
                    const intervalLabel = SIMPLE_LABELS[sem];
                    const colors = MusicTheory.getIntervalColor(intervalLabel);
                    circle.setAttribute('fill', colors.fill);
                    circle.setAttribute('stroke', colors.border);
                    text.setAttribute('fill', colors.text);
                } else {
                    const fill = idx % 2 === 0 ? '#000' : '#777';
                    circle.setAttribute('fill', fill);
                    circle.setAttribute('stroke', fill);
                    text.setAttribute('fill', '#fff');
                }
                text.setAttribute('visibility', settings.showLabels ? 'visible' : 'hidden');
                const ilText = g.querySelector('.interval-label');
                if (ilText) {
                    ilText.setAttribute('visibility',
                        (settings.showLabels && settings.showIntervalLabels) ? 'visible' : 'hidden');
                }
            });

            // Reset sequence
            gameState.currentDegreeIndex = 0;
            gameState.inputLocked = false;
            if (config.scaleChords) paintScaleChordCircle();

            updateBuilderCenterText();
        }, 400);
    }

    function handleChordComplete() {
        gameState.answered = true;
        if (!gameState.hadMistake) {
            gameState.correctCount++;
        }

        // Capture timing
        const elapsed = performance.now() - gameState.questionStartTime;
        logQuestionTime(gameState, {
            root: gameState.currentRoot,
            type: gameState.currentChordType,
            timeMs: Math.round(elapsed),
            correct: !gameState.hadMistake
        }, commitSessionStats);

        const api = gameState.circleApi;
        if (!api) return;

        const rootIndex = gameState.currentRootIndex;
        const chordNoteSet = new Set(gameState.chordNotes);

        // Fade out non-chord notes
        api.noteGroups.forEach(g => {
            const idx = parseInt(g.getAttribute('data-note-index'));
            if (!chordNoteSet.has(idx)) {
                g.style.opacity = '0.1';
                const ilText = g.querySelector('.interval-label');
                if (ilText) ilText.setAttribute('visibility', 'hidden');
            }
        });

        // Ensure all chord notes show interval colors and visible labels
        api.noteGroups.forEach(g => {
            const idx = parseInt(g.getAttribute('data-note-index'));
            if (chordNoteSet.has(idx)) {
                const text = g.querySelector('text');
                const circle = g.querySelector('circle');
                if (text) text.setAttribute('visibility', 'visible');
                const sem = ((idx - rootIndex) + 12) % 12;
                const intervalLabel = SIMPLE_LABELS[sem];
                const colors = MusicTheory.getIntervalColor(intervalLabel);
                circle.setAttribute('fill', colors.fill);
                circle.setAttribute('stroke', colors.border);
                text.setAttribute('fill', colors.text);
                const ilText = g.querySelector('.interval-label');
                if (ilText && settings.showIntervalLabels) {
                    ilText.setAttribute('visibility', 'visible');
                }
            }
        });

        // Update center text
        const useFlats = MusicTheory.shouldUseFlats(gameState.currentRoot);
        const intervalText = api.questionGroup.querySelector('.question-interval');
        const rootText = api.questionGroup.querySelector('.question-root');
        const notesText = api.questionGroup.querySelector('.question-notes');
        if (intervalText) {
            intervalText.textContent = gameState.currentRoot + ' ' + (gameState.scaleChordQuestion ? scaleChordName(gameState.scaleChordQuestion) : MusicTheory.CHORD_TYPES[gameState.currentChordType].name);
            if (gameState.scaleChordQuestion) showScaleChordHeading(intervalText, api);
        }
        if (rootText && notesText) {
            var notes = gameState.chordNotes.map(function(idx) {
                return getBuilderNoteName(idx);
            });
            setCenterColumns(rootText, gameState.chordIntervals, notesText, notes, api.center, api.size);
        }

        // Play chord
        const gamesState = GameSession.getState();
        if (gamesState && gamesState.soundEnabled && !voiceInput.enabled) {
            const useFlats = MusicTheory.shouldUseFlats(gameState.currentRoot);
            const chordNoteNames = gameState.scaleChordQuestion ? scaleChordMIDIs(gameState.scaleChordQuestion,GAME_OCTAVE*12+12).map((midi,i)=>gameState.scaleChordQuestion.notes[i]+String(Math.floor(midi/12)-1)) : gameState.chordNotes.map(noteIdx => {
                const name = MusicTheory.getNoteName(noteIdx, useFlats);
                return name + getNoteOctave(noteIdx, gameState.currentRootIndex);
            });
            Sound.playChord(chordNoteNames);
        }

        if (config.scaleChords) paintScaleChordCircle();
        GameSession.markReady();
    }

    function showResults() {
        voiceInput.finish();
        const content = document.getElementById('game-content');
        if (!content) return;

        content.innerHTML = '';

        const wrapper = document.createElement('div');
        wrapper.className = 'game-title-page';

        const title = document.createElement('h1');
        title.className = 'game-title';
        title.textContent = 'Results';
        wrapper.appendChild(title);

        const score = document.createElement('div');
        score.className = 'game-score';
        score.textContent = `${gameState.correctCount} / ${gameState.totalRounds}`;
        wrapper.appendChild(score);

        const pct = document.createElement('div');
        pct.className = 'game-score-pct';
        const percent = Math.round((gameState.correctCount / gameState.totalRounds) * 100);
        pct.textContent = `${percent}%`;
        wrapper.appendChild(pct);

        // Session reaction time matrix
        const rtContainer = document.createElement('div');
        rtContainer.className = 'rt-chart-container';
        const timesByRootColumn = {};
        gameState.questionTimes.forEach(q => {
            const column = q.type !== undefined ? q.type : q.semitone;
            if (!timesByRootColumn[q.root]) {
                timesByRootColumn[q.root] = {};
            }
            if (!timesByRootColumn[q.root][column]) {
                timesByRootColumn[q.root][column] = { total: 0, count: 0 };
            }
            timesByRootColumn[q.root][column].total += q.timeMs;
            timesByRootColumn[q.root][column].count++;
        });
        const timeData = {};
        Object.keys(timesByRootColumn).forEach(root => {
            timeData[root] = {};
            Object.keys(timesByRootColumn[root]).forEach(col => {
                const entry = timesByRootColumn[root][col];
                timeData[root][col] = Math.round(entry.total / entry.count);
            });
        });
        const isBuilder = gameState.activeMode === 'scale-builder' || gameState.activeMode === 'chord-builder';
        if (isBuilder) {
            const allTypes = gameState.activeMode === 'chord-builder' ? ALL_CHORD_TYPES : ALL_SCALE_TYPES;
            const typeNameFn = gameState.activeMode === 'chord-builder'
                ? c => MusicTheory.CHORD_TYPES[c].name
                : s => MusicTheory.SCALES[s].name;
            renderBuilderReactionTimeMatrix(rtContainer, timeData, 'Reaction Times', allTypes, typeNameFn);
        } else {
            renderReactionTimeMatrix(rtContainer, timeData, 'Reaction Times');
        }
        wrapper.appendChild(rtContainer);

        const btnRow = document.createElement('div');
        btnRow.className = 'game-btn-row';

        const logBtn = document.createElement('button');
        logBtn.className = 'game-start-btn';
        logBtn.textContent = 'Log & Play Again';
        logBtn.addEventListener('click', () => {
            commitSessionStats();
            if (validateSettings()) startGame();
        });
        btnRow.appendChild(logBtn);

        const logMenuBtn = document.createElement('button');
        logMenuBtn.className = 'game-start-btn game-btn-secondary';
        logMenuBtn.textContent = 'Log & Menu';
        logMenuBtn.addEventListener('click', () => {
            commitSessionStats();
            renderTitlePage();
        });
        btnRow.appendChild(logMenuBtn);

        const playAgainBtn = document.createElement('button');
        playAgainBtn.className = 'game-start-btn game-btn-secondary';
        playAgainBtn.textContent = 'Play Again';
        playAgainBtn.addEventListener('click', () => {
            if (validateSettings()) startGame();
        });
        btnRow.appendChild(playAgainBtn);

        const menuBtn = document.createElement('button');
        menuBtn.className = 'game-start-btn game-btn-secondary';
        menuBtn.textContent = 'Menu';
        menuBtn.addEventListener('click', renderTitlePage);
        btnRow.appendChild(menuBtn);

        wrapper.appendChild(btnRow);
        voiceInput.mount(wrapper);
        content.appendChild(wrapper);
    }

    // ---- Stats Visualization ----

    function renderReactionTimeMatrix(container, timeData, heading) {
        // timeData: { root: { semitone: avgTimeMs } }
        const testedRoots = [];
        const testedIntervals = new Set();

        ALL_ROOTS.forEach(root => {
            if (timeData[root]) {
                testedRoots.push(root);
                Object.keys(timeData[root]).forEach(s => testedIntervals.add(parseInt(s)));
            }
        });

        const sortedIntervals = Array.from(testedIntervals).sort((a, b) => a - b);
        if (sortedIntervals.length === 0) return;

        const h = document.createElement('div');
        h.className = 'rt-chart-heading';
        h.textContent = heading;
        container.appendChild(h);

        // Compute global min/max for color scaling
        let minTime = Infinity, maxTime = -Infinity;
        testedRoots.forEach(root => {
            sortedIntervals.forEach(s => {
                const t = timeData[root][s];
                if (t !== undefined) {
                    if (t < minTime) minTime = t;
                    if (t > maxTime) maxTime = t;
                }
            });
        });

        const table = document.createElement('div');
        table.className = 'stats-table';

        // Header row
        const headerRow = document.createElement('div');
        headerRow.className = 'stats-row';
        const emptyCell = document.createElement('div');
        emptyCell.className = 'stats-root-label';
        headerRow.appendChild(emptyCell);

        sortedIntervals.forEach(s => {
            const cell = document.createElement('div');
            cell.className = 'stats-cell stats-cell-header';
            cell.textContent = getIntervalLabel(s);
            headerRow.appendChild(cell);
        });
        table.appendChild(headerRow);

        // Data rows
        testedRoots.forEach(root => {
            const row = document.createElement('div');
            row.className = 'stats-row';

            const rootCell = document.createElement('div');
            rootCell.className = 'stats-root-label';
            rootCell.textContent = root;
            row.appendChild(rootCell);

            sortedIntervals.forEach(s => {
                const cell = document.createElement('div');
                cell.className = 'stats-cell';

                const t = timeData[root][s];
                if (t !== undefined) {
                    cell.style.backgroundColor = reactionTimeToColor(t, minTime, maxTime);
                    cell.textContent = formatTime(t);
                    cell.title = `${getIntervalLabel(s)} from ${root}: ${formatTime(t)}`;
                    // Dark text for fast (green/yellow), light for slow (red/orange)
                    const ratio = maxTime === minTime ? 0 : (t - minTime) / (maxTime - minTime);
                    cell.style.color = ratio > 0.7 ? '#fff' : '#000';
                } else {
                    cell.style.backgroundColor = '#f0f0f0';
                }
                row.appendChild(cell);
            });
            table.appendChild(row);
        });

        container.appendChild(table);
    }

    function renderBuilderReactionTimeMatrix(container, timeData, heading, allTypes, typeNameFn) {
        // timeData: { root: { type: avgTimeMs } }
        const testedRoots = [];
        const testedTypes = new Set();

        ALL_ROOTS.forEach(root => {
            if (timeData[root]) {
                testedRoots.push(root);
                Object.keys(timeData[root]).forEach(t => testedTypes.add(t));
            }
        });

        const sortedTypes = allTypes.filter(t => testedTypes.has(t));
        if (sortedTypes.length === 0) return;

        const h = document.createElement('div');
        h.className = 'rt-chart-heading';
        h.textContent = heading;
        container.appendChild(h);

        // Compute global min/max for color scaling
        let minTime = Infinity, maxTime = -Infinity;
        testedRoots.forEach(root => {
            sortedTypes.forEach(t => {
                const v = timeData[root][t];
                if (v !== undefined) {
                    if (v < minTime) minTime = v;
                    if (v > maxTime) maxTime = v;
                }
            });
        });

        const table = document.createElement('div');
        table.className = 'stats-table';

        // Header row
        const headerRow = document.createElement('div');
        headerRow.className = 'stats-row';
        const emptyCell = document.createElement('div');
        emptyCell.className = 'stats-root-label';
        headerRow.appendChild(emptyCell);

        sortedTypes.forEach(t => {
            const cell = document.createElement('div');
            cell.className = 'stats-cell stats-cell-header';
            cell.textContent = typeNameFn(t);
            headerRow.appendChild(cell);
        });
        table.appendChild(headerRow);

        // Data rows
        testedRoots.forEach(root => {
            const row = document.createElement('div');
            row.className = 'stats-row';

            const rootCell = document.createElement('div');
            rootCell.className = 'stats-root-label';
            rootCell.textContent = root;
            row.appendChild(rootCell);

            sortedTypes.forEach(t => {
                const cell = document.createElement('div');
                cell.className = 'stats-cell';

                const v = timeData[root][t];
                if (v !== undefined) {
                    cell.style.backgroundColor = reactionTimeToColor(v, minTime, maxTime);
                    cell.textContent = formatTime(v);
                    cell.title = `${typeNameFn(t)} from ${root}: ${formatTime(v)}`;
                    const ratio = maxTime === minTime ? 0 : (v - minTime) / (maxTime - minTime);
                    cell.style.color = ratio > 0.7 ? '#fff' : '#000';
                } else {
                    cell.style.backgroundColor = '#f0f0f0';
                }
                row.appendChild(cell);
            });
            table.appendChild(row);
        });

        container.appendChild(table);
    }

    function renderStats(container) {
        container.innerHTML = '';

        const statsKey = getStatsKey();
        const gameStats = stats[statsKey];
        if (!gameStats || Object.keys(gameStats).length === 0) {
            const msg = document.createElement('p');
            msg.className = 'game-explanation';
            msg.textContent = 'No stats yet. Play a round to see your accuracy!';
            container.appendChild(msg);
            return;
        }

        if (gameState.activeMode === 'chord-builder') {
            // Chord builder stats: columns = chord types
            const testedChords = new Set();
            const testedRoots = [];

            ALL_ROOTS.forEach(root => {
                if (gameStats[root]) {
                    testedRoots.push(root);
                    Object.keys(gameStats[root]).forEach(c => testedChords.add(c));
                }
            });

            // Sort chord types in the same order as ALL_CHORD_TYPES
            const sortedChords = ALL_CHORD_TYPES.filter(c => testedChords.has(c));
            if (sortedChords.length === 0) return;

            const table = document.createElement('div');
            table.className = 'stats-table';

            // Header row
            const headerRow = document.createElement('div');
            headerRow.className = 'stats-row';
            const emptyCell = document.createElement('div');
            emptyCell.className = 'stats-root-label';
            headerRow.appendChild(emptyCell);

            sortedChords.forEach(c => {
                const cell = document.createElement('div');
                cell.className = 'stats-cell stats-cell-header';
                cell.textContent = MusicTheory.CHORD_TYPES[c].name;
                headerRow.appendChild(cell);
            });
            table.appendChild(headerRow);

            // Data rows
            testedRoots.forEach(root => {
                const row = document.createElement('div');
                row.className = 'stats-row';

                const rootCell = document.createElement('div');
                rootCell.className = 'stats-root-label';
                rootCell.textContent = root;
                row.appendChild(rootCell);

                sortedChords.forEach(c => {
                    const cell = document.createElement('div');
                    cell.className = 'stats-cell';

                    const data = gameStats[root][c];
                    if (data && data.tested > 0) {
                        const ratio = data.correct / data.tested;
                        const pct = Math.round(ratio * 100);
                        cell.style.backgroundColor = accuracyToColor(ratio);
                        cell.textContent = `${pct}%`;
                        cell.title = `${MusicTheory.CHORD_TYPES[c].name} from ${root}: ${data.correct}/${data.tested} (${pct}%)`;
                        cell.style.color = ratio > 0.3 && ratio < 0.7 ? '#000' : ratio >= 0.7 ? '#000' : '#fff';
                    } else {
                        cell.style.backgroundColor = '#f0f0f0';
                    }
                    row.appendChild(cell);
                });
                table.appendChild(row);
            });

            container.appendChild(table);

            // Avg reaction time matrix for chord-builder
            const chordTimeData = {};
            let hasChordTimeData = false;
            testedRoots.forEach(root => {
                sortedChords.forEach(c => {
                    const data = gameStats[root][c];
                    if (data && (data.timedCount || 0) > 0) {
                        if (!chordTimeData[root]) chordTimeData[root] = {};
                        chordTimeData[root][c] = Math.round((data.totalTimeMs || 0) / data.timedCount);
                        hasChordTimeData = true;
                    }
                });
            });
            if (hasChordTimeData) {
                const rtContainer = document.createElement('div');
                rtContainer.className = 'rt-chart-container';
                renderBuilderReactionTimeMatrix(rtContainer, chordTimeData, 'Avg Reaction Time',
                    ALL_CHORD_TYPES, c => MusicTheory.CHORD_TYPES[c].name);
                container.appendChild(rtContainer);
            }
            return;
        }

        if (gameState.activeMode === 'scale-builder') {
            // Scale builder stats: columns = scale types
            const testedScales = new Set();
            const testedRoots = [];

            ALL_ROOTS.forEach(root => {
                if (gameStats[root]) {
                    testedRoots.push(root);
                    Object.keys(gameStats[root]).forEach(s => testedScales.add(s));
                }
            });

            // Sort scale types in the same order as ALL_SCALE_TYPES
            const sortedScales = ALL_SCALE_TYPES.filter(s => testedScales.has(s));
            if (sortedScales.length === 0) return;

            const table = document.createElement('div');
            table.className = 'stats-table';

            // Header row
            const headerRow = document.createElement('div');
            headerRow.className = 'stats-row';
            const emptyCell = document.createElement('div');
            emptyCell.className = 'stats-root-label';
            headerRow.appendChild(emptyCell);

            sortedScales.forEach(s => {
                const cell = document.createElement('div');
                cell.className = 'stats-cell stats-cell-header';
                cell.textContent = MusicTheory.SCALES[s].name;
                headerRow.appendChild(cell);
            });
            table.appendChild(headerRow);

            // Data rows
            testedRoots.forEach(root => {
                const row = document.createElement('div');
                row.className = 'stats-row';

                const rootCell = document.createElement('div');
                rootCell.className = 'stats-root-label';
                rootCell.textContent = root;
                row.appendChild(rootCell);

                sortedScales.forEach(s => {
                    const cell = document.createElement('div');
                    cell.className = 'stats-cell';

                    const data = gameStats[root][s];
                    if (data && data.tested > 0) {
                        const ratio = data.correct / data.tested;
                        const pct = Math.round(ratio * 100);
                        cell.style.backgroundColor = accuracyToColor(ratio);
                        cell.textContent = `${pct}%`;
                        cell.title = `${MusicTheory.SCALES[s].name} from ${root}: ${data.correct}/${data.tested} (${pct}%)`;
                        cell.style.color = ratio > 0.3 && ratio < 0.7 ? '#000' : ratio >= 0.7 ? '#000' : '#fff';
                    } else {
                        cell.style.backgroundColor = '#f0f0f0';
                    }
                    row.appendChild(cell);
                });
                table.appendChild(row);
            });

            container.appendChild(table);

            // Avg reaction time matrix for scale-builder
            const scaleTimeData = {};
            let hasScaleTimeData = false;
            testedRoots.forEach(root => {
                sortedScales.forEach(s => {
                    const data = gameStats[root][s];
                    if (data && (data.timedCount || 0) > 0) {
                        if (!scaleTimeData[root]) scaleTimeData[root] = {};
                        scaleTimeData[root][s] = Math.round((data.totalTimeMs || 0) / data.timedCount);
                        hasScaleTimeData = true;
                    }
                });
            });
            if (hasScaleTimeData) {
                const rtContainer = document.createElement('div');
                rtContainer.className = 'rt-chart-container';
                renderBuilderReactionTimeMatrix(rtContainer, scaleTimeData, 'Avg Reaction Time',
                    ALL_SCALE_TYPES, s => MusicTheory.SCALES[s].name);
                container.appendChild(rtContainer);
            }
            return;
        }

        // Interval-based stats (existing modes)
        const testedIntervals = new Set();
        const testedRoots = [];

        // Sort roots chromatically
        ALL_ROOTS.forEach(root => {
            if (gameStats[root]) {
                testedRoots.push(root);
                Object.keys(gameStats[root]).forEach(s => testedIntervals.add(parseInt(s)));
            }
        });

        const sortedIntervals = Array.from(testedIntervals).sort((a, b) => a - b);
        if (sortedIntervals.length === 0) return;

        const table = document.createElement('div');
        table.className = 'stats-table';

        // Header row
        const headerRow = document.createElement('div');
        headerRow.className = 'stats-row';
        const emptyCell = document.createElement('div');
        emptyCell.className = 'stats-root-label';
        headerRow.appendChild(emptyCell);

        sortedIntervals.forEach(s => {
            const cell = document.createElement('div');
            cell.className = 'stats-cell stats-cell-header';
            cell.textContent = getIntervalLabel(s);
            headerRow.appendChild(cell);
        });
        table.appendChild(headerRow);

        // Data rows
        testedRoots.forEach(root => {
            const row = document.createElement('div');
            row.className = 'stats-row';

            const rootCell = document.createElement('div');
            rootCell.className = 'stats-root-label';
            rootCell.textContent = root;
            row.appendChild(rootCell);

            sortedIntervals.forEach(s => {
                const cell = document.createElement('div');
                cell.className = 'stats-cell';

                const data = gameStats[root][s];
                if (data && data.tested > 0) {
                    const ratio = data.correct / data.tested;
                    const pct = Math.round(ratio * 100);
                    cell.style.backgroundColor = accuracyToColor(ratio);
                    cell.textContent = `${pct}%`;
                    cell.title = `${getIntervalLabel(s)} from ${root}: ${data.correct}/${data.tested} (${pct}%)`;
                    // Dark text on light backgrounds, light on dark
                    cell.style.color = ratio > 0.3 && ratio < 0.7 ? '#000' : ratio >= 0.7 ? '#000' : '#fff';
                } else {
                    cell.style.backgroundColor = '#f0f0f0';
                }
                row.appendChild(cell);
            });
            table.appendChild(row);
        });

        container.appendChild(table);

        // Avg reaction time matrix (interval modes only)
        const timeData = {};
        let hasTimeData = false;
        testedRoots.forEach(root => {
            sortedIntervals.forEach(s => {
                const data = gameStats[root][s];
                if (data && (data.timedCount || 0) > 0) {
                    if (!timeData[root]) timeData[root] = {};
                    timeData[root][s] = Math.round((data.totalTimeMs || 0) / data.timedCount);
                    hasTimeData = true;
                }
            });
        });
        if (hasTimeData) {
            const rtContainer = document.createElement('div');
            rtContainer.className = 'rt-chart-container';
            renderReactionTimeMatrix(rtContainer, timeData, 'Avg Reaction Time');
            container.appendChild(rtContainer);
        }
    }

    // ---- Cleanup ----

    function cleanup() {
        voiceInput.stop();
        gameState.circleApi = null;
    }

    // ---- Init ----

    loadSettings();
    loadStats();

    return {
        configuration:{key:STORAGE_KEY_SETTINGS,get:()=>JSON.parse(JSON.stringify(settings)),set:value=>{settings=JSON.parse(JSON.stringify(value));}},
        continueRound: nextQuestion,
        startRound: () => { if (!validateSettings()) return false; startGame(); return true; },
        renderTitlePage,
        renderSettings,
        cleanup,
        pauseVoice: voiceInput.pause,
        advance: nextQuestion,
        handleInstrument(event) {
            if(event.type!=='note')return;
            instrumentAnswer=true;
            try { handleNoteKey(event.midi%12); }
            finally { instrumentAnswer=false; }
            return gameState.answered?'Correct':'Played note submitted.';
        },
        handleNoteKey,
        repeatQuestion
    };
}

export const IntervalTraining = createIntervalTrainingGame({
    settingsKey: 'fretboard-interval-training-settings',
    statsKey: 'fretboard-games-stats',
    statsPrefix: '',
    title: 'Interval Training'
});
export const BlindIntervalTraining = createIntervalTrainingGame({
    settingsKey: 'fretboard-blind-interval-training-settings',
    statsKey: 'fretboard-games-stats',
    statsPrefix: 'blind-',
    title: 'Blind Interval Training'
});

export const ScaleChordBuilder = createIntervalTrainingGame({
    settingsKey: 'fretboard-scale-chord-builder-settings',
    statsKey: 'fretboard-games-stats', statsPrefix: 'scale-degree-',
    title: 'Scale Chord Builder', scaleChords: true
});
