import {nativePlayback,hasNativePlayback} from './native-playback.js';
/**
 * Sound Module - Audio playback for chords using Tone.js
 * Exports playChord, playNote, playInterval, playArpeggio, playError,
 * getParams, getDefaults, setParam
 */
/* global Tone */

import * as MusicTheory from './music-theory.js';

const defaults = {
    oscillatorType: 'sawtooth',
    attack: 0.005,
    decay: 0.49,
    sustain: 0,
    release: 0.71,
    volume: -12,
    limiterThreshold: -6,
    strumDelay: 0.08,
    arpeggioDelay: 0.15,
    noteDuration: 0.8,
    arpeggioNoteDuration: 1,
    filterType: 'lowpass',
    filterFrequency: 4140,
    filterQ: 0.1,
    reverbDecay: 2.4,
    reverbWet: 0.5
};

const params = { ...defaults };

let noteLevel = 1;
export function setNoteLevel(value) {
    noteLevel = Number.isFinite(value) ? Math.max(0, Math.min(4, value)) : 1;
    if (synth) synth.volume.value = params.volume + (noteLevel ? 20 * Math.log10(noteLevel) : -Infinity);
}
let synth = null;
let errorSynth = null;
let spellingSynth = null;
let filter = null;
let reverb = null;
let limiter = null;
let playbackRequest = 0;

// Audio startup may stay pending until a later user gesture. Do not replay
// stale selections alongside the chord the user actually tapped to unlock it.
async function preparePlayback() {
    const request = ++playbackRequest;
    await Tone.start();
    if (request !== playbackRequest) return false;
    ensureSynth();
    return true;
}

/**
 * Lazy-initialize the effect chain and PolySynth on first use.
 * Constructing Tone nodes lazily keeps a failed Tone.js CDN load from
 * breaking anything except audio playback.
 */
function ensureSynth() {
    if (!filter) {
        filter = new Tone.Filter({ type: params.filterType, frequency: params.filterFrequency, Q: params.filterQ });
        reverb = new Tone.Reverb({ decay: params.reverbDecay, wet: params.reverbWet });
        limiter = new Tone.Limiter(params.limiterThreshold).toDestination();
        filter.connect(reverb);
        reverb.connect(limiter);
    }
    if (!synth) {
        synth = new Tone.PolySynth(Tone.Synth, {
            oscillator: { type: params.oscillatorType },
            envelope: {
                attack: params.attack,
                decay: params.decay,
                sustain: params.sustain,
                release: params.release
            }
        }).connect(filter);
        setNoteLevel(noteLevel);
    }
}

function getParams() {
    return { ...params };
}

function getDefaults() {
    return { ...defaults };
}

function setParam(key, value) {
    if (!(key in defaults)) return;
    params[key] = value;

    // Effect nodes are created lazily; params are picked up at construction
    if (filter) {
        switch (key) {
            case 'limiterThreshold':
                limiter.threshold.value = value;
                return;
            case 'filterType':
                filter.type = value;
                return;
            case 'filterFrequency':
                filter.frequency.value = value;
                return;
            case 'filterQ':
                filter.Q.value = value;
                return;
            case 'reverbDecay':
                reverb.decay = value;
                reverb.generate();
                return;
            case 'reverbWet':
                reverb.wet.value = value;
                return;
        }
    }

    if (!synth) return;

    switch (key) {
        case 'oscillatorType':
            synth.set({ oscillator: { type: value } });
            break;
        case 'attack':
        case 'decay':
        case 'sustain':
        case 'release':
            synth.set({ envelope: { [key]: value } });
            break;
        case 'volume':
            setNoteLevel(noteLevel);
            break;
        // strumDelay, arpeggioDelay, noteDuration, arpeggioNoteDuration
        // are read at call time — no live update needed
    }
}

/**
 * Assign octaves to note names so they ascend from octave 3
 * If a note's chromatic index is <= the previous note's index, bump the octave
 * @param {string[]} noteNames - Array of note names (e.g. ['C', 'E', 'G'])
 * @returns {string[]} Notes with octaves (e.g. ['C3', 'E3', 'G3'])
 */
function assignOctaves(noteNames, startOctave) {
    let octave = startOctave || 3;
    let prevIndex = -1;
    const result = [];

    for (const name of noteNames) {
        const index = MusicTheory.getNoteIndex(name);
        if (prevIndex >= 0 && index <= prevIndex) {
            octave++;
        }
        // Tone.js uses standard note names - convert flats to sharps for compatibility
        const sharpName = MusicTheory.CHROMATIC_NOTES[index];
        result.push(sharpName + octave);
        prevIndex = index;
    }

    return result;
}

/**
 * Play a chord given an array of note names
 * @param {string[]} noteNames - Note names from buildChord() (e.g. ['C', 'E', 'G'])
 */
function sendNativeNotes(notes) {
    return nativePlayback({action:'notes',notes,volume:Math.pow(10,params.volume/20)*noteLevel,oscillator:params.oscillatorType});
}
function namedNativeNotes(notes,delay,duration) {
    return notes.map((note,i)=>{const match=/^([A-Ga-g][#b]*)(-?\d+)$/.exec(note);return {midi:12*(Number(match[2])+1)+MusicTheory.getNoteIndex(match[1]),at:i*delay,duration};});
}
async function playChord(noteNames, startOctave, onPluck) {
    if (!noteNames || noteNames.length === 0) return;

    const hasOctaves = noteNames.some(n => /\d/.test(n));
    let notesWithOctaves;
    if (hasOctaves) {
        notesWithOctaves = noteNames.map(n => {
            const match = n.match(/^([A-Ga-g][#b]*)(\d+)$/);
            if (match) {
                const index = MusicTheory.getNoteIndex(match[1]);
                return MusicTheory.CHROMATIC_NOTES[index] + match[2];
            }
            return n;
        });
    } else {
        notesWithOctaves = assignOctaves(noteNames, startOctave);
    }

    if (hasNativePlayback()) {
        sendNativeNotes(namedNativeNotes(notesWithOctaves,params.strumDelay,params.noteDuration));
        if(onPluck)notesWithOctaves.forEach((note,i)=>setTimeout(()=>onPluck(note),i*params.strumDelay*1000));
        return;
    }
    if (!await preparePlayback()) return;
    const now = Tone.now();
    notesWithOctaves.forEach((note, i) => {
        const time = now + i * params.strumDelay;
        synth.triggerAttackRelease(note, params.noteDuration, time);
        if (onPluck) Tone.Draw.schedule(() => onPluck(note), time);
    });
}

/**
 * Play a single note
 * @param {string} noteName - Note name (e.g. 'C', 'Eb')
 * @param {number} octave - Octave number (default 4)
 * @param {number} duration - Duration in seconds (default params.noteDuration)
 */
async function playNote(noteName, octave, duration) {
    if (octave === undefined) octave = 4;
    if (duration === undefined) duration = params.noteDuration;
    if (sendNativeNotes([{midi:12*(octave+1)+MusicTheory.getNoteIndex(noteName),at:0,duration}])) return;

    if (!await preparePlayback()) return;

    const index = MusicTheory.getNoteIndex(noteName);
    const sharpName = MusicTheory.CHROMATIC_NOTES[index];
    synth.triggerAttackRelease(sharpName + octave, duration);
}

/**
 * Play an interval (root + target note)
 * @param {string} rootName - Root note name
 * @param {string} targetName - Target note name
 * @param {number} semitone - Semitone distance (for octave calculation)
 * @param {number} rootOctave - Root octave (default 3)
 */
async function playInterval(rootName, targetName, semitone, rootOctave) {
    if (rootOctave === undefined) rootOctave = 3;

    const rootIndex = MusicTheory.getNoteIndex(rootName);
    const targetIndex = MusicTheory.getNoteIndex(targetName);
    const rootSharp = MusicTheory.CHROMATIC_NOTES[rootIndex];
    const targetSharp = MusicTheory.CHROMATIC_NOTES[targetIndex];

    let targetOctave = rootOctave;
    if (semitone !== undefined && semitone >= 12) {
        targetOctave += Math.floor(semitone / 12);
    } else if (targetIndex < rootIndex) {
        targetOctave++;
    }

    if(sendNativeNotes([{midi:12*(rootOctave+1)+rootIndex,at:0,duration:params.noteDuration},{midi:12*(targetOctave+1)+targetIndex,at:params.strumDelay,duration:params.noteDuration}]))return;
    if (!await preparePlayback()) return;
    const now = Tone.now();
    synth.triggerAttackRelease(rootSharp + rootOctave, params.noteDuration, now);
    synth.triggerAttackRelease(targetSharp + targetOctave, params.noteDuration, now + params.strumDelay);
}

/**
 * Play notes as an arpeggio (one at a time with longer delay)
 * @param {string[]} noteNames - Note names (e.g. ['C', 'D', 'E', 'F', 'G', 'A', 'B'])
 */
async function playArpeggio(noteNames) {
    if (!noteNames || noteNames.length === 0) return;

    const notesWithOctaves = assignOctaves(noteNames);
    if(sendNativeNotes(namedNativeNotes(notesWithOctaves,params.arpeggioDelay,params.arpeggioNoteDuration)))return;
    if (!await preparePlayback()) return;
    const now = Tone.now();
    notesWithOctaves.forEach((note, i) => {
        synth.triggerAttackRelease(note, params.arpeggioNoteDuration, now + i * params.arpeggioDelay);
    });
}

/**
 * Play a short "wrong answer" buzz: two quick descending square-wave tones
 * a tritone apart, dry (no reverb) so it reads as a signal, not music.
 */
async function playError() {
    if(nativePlayback({action:'notes',notes:[{midi:46,at:0,duration:0.11},{midi:40,at:0.13,duration:0.22}],volume:0.16*noteLevel,cue:'error',oscillator:'square'}))return;
    if (!await preparePlayback()) return;
    if (!errorSynth) {
        errorSynth = new Tone.Synth({
            oscillator: { type: 'square' },
            envelope: { attack: 0.005, decay: 0.05, sustain: 0.7, release: 0.06 }
        }).connect(limiter);
        errorSynth.volume.value = -20;
    }
    errorSynth.volume.value = -16 + (noteLevel ? 20*Math.log10(noteLevel) : -Infinity);
    const now = Tone.now();
    errorSynth.triggerAttackRelease('A#2', 0.11, now);
    errorSynth.triggerAttackRelease('E2', 0.22, now + 0.13);
}

// A quiet, rounded cue for correct pitch with incorrect notation.
async function playSpellingRetry() {
    if(nativePlayback({action:'notes',notes:[{midi:64,at:0,duration:0.12}],volume:0.06,oscillator:'sine'}))return;
    if (!await preparePlayback()) return;
    if (!spellingSynth) {
        spellingSynth = new Tone.Synth({
            oscillator: { type: 'sine' },
            envelope: { attack: 0.01, decay: 0.08, sustain: 0, release: 0.12 }
        }).connect(limiter);
        spellingSynth.volume.value = -24;
    }
    spellingSynth.triggerAttackRelease('E4', 0.12, Tone.now());
}

export { playSpellingRetry, playChord, playNote, playInterval, playArpeggio, playError, getParams, getDefaults, setParam };


let successSynth = null;
/** Short, bright desk-bell feedback, separate from musical target notes. */
export async function playSuccess(isCurrent = () => true) {
    if (!isCurrent()) return false;
    if(nativePlayback({action:'notes',cue:'bell',notes:[{midi:84,at:0,duration:0.7}],volume:0.22*noteLevel}))return true;
    if (!await preparePlayback() || !isCurrent()) return false;
    if (!successSynth) successSynth = new Tone.PolySynth(Tone.Synth, {
        oscillator:{type:'sine'},envelope:{attack:0.002,decay:0.55,sustain:0,release:0.1}
    }).connect(limiter);
    successSynth.volume.value = -13 + (noteLevel ? 20*Math.log10(noteLevel) : -Infinity);
    const now=Tone.now();
    // Inharmonic partials give the single strike a metallic bell character.
    for(const [ratio,velocity] of [[1,1],[2.76,0.45],[5.4,0.18]])successSynth.triggerAttackRelease(1046.5*ratio,0.6,now,velocity);
    return true;
}
