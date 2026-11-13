import {drillChord} from './scale-chord-drills.js';
import { SCALES, CHORD_TYPES, buildScale, getNoteIndex } from './music-theory.js';
export const TRIAD_SCALES = Object.keys(SCALES).filter(key => SCALES[key].intervals.length === 7);
export function scaleChordQuestions(roots, scales, sizes = [3]) {
    const counts=[...new Set((Array.isArray(sizes)?sizes:[Number(sizes)||3]).filter(n=>Number.isInteger(n)&&n>=3&&n<=7))];
    const questions = [];
    for (const scaleRoot of roots) for (const scaleType of scales) {
        if (!TRIAD_SCALES.includes(scaleType)) continue;
        const scale = buildScale(scaleRoot, scaleType);
        for (let degree = 0; degree < 7; degree++) for (const count of counts) {
            const notes = Array.from({length:count},(_,i)=>i*2).map(offset => scale.notes[(degree + offset) % 7]);
            const pitches = notes.map(getNoteIndex);
            const steps = pitches.slice(1,3).map(pitch => (pitch - pitches[0] + 12) % 12).join(',');
            const chordType = { '4,7': 'maj', '3,7': 'min', '3,6': 'dim', '4,8': 'aug' }[steps];
            if (chordType) {
                const natural=[0,4,7,11,2,5,9];
                const intervals=pitches.map((p,i)=>{
                    const delta=((p-pitches[0]-natural[i]+18)%12)-6;
                    return (delta<0?'b'.repeat(-delta):'#'.repeat(delta))+String(1+i*2);
                });
                const drill=drillChord(scaleRoot,scaleType,degree+1,count);
                questions.push({...drill,root:notes[0],chordType,scaleRoot,scaleType,degree:degree+1,notes,intervals,formula:intervals,chordSize:count});
            }
        }
    }
    return questions;
}

export function scaleChordDegree(question, roman = false) {
    if (!roman) return String(question.degree);
    const numeral = ['I','II','III','IV','V','VI','VII'][question.degree - 1];
    let label=question.chordType==='min'?numeral.toLowerCase():question.chordType==='dim'?numeral.toLowerCase()+'°':numeral+(question.chordType==='aug'?'+':'');
    if(question.chordSize>3){
        if(question.chordType==='dim' && question.intervals[3]==='b7')label=label.replace('°','ø');
        label+=(question.intervals[3]==='7'?'maj':'')+String(question.chordSize*2-1);
        const altered=question.intervals.slice(4).filter(i=>/^[b#]/.test(i));
        if(altered.length)label+='('+altered.join(',')+')';
    }
    return label;
}

export function scaleChordName(question) {
    if(question.label)return question.label;
    const intervals=question.intervals;
    if(!intervals)return CHORD_TYPES[question.chordType].name;
    const exact=Object.values(CHORD_TYPES).find(c=>c.intervals.join(',')===intervals.join(','));
    if(exact)return exact.name;
    const seventh=Object.values(CHORD_TYPES).find(c=>c.intervals.join(',')===intervals.slice(0,4).join(','));
    return (seventh?.name || CHORD_TYPES[question.chordType].name) + ' (' + intervals.slice(seventh?4:3).join(', ') + ')';
}

export function scaleChordMIDIs(question,base=36){
    let previous=base+getNoteIndex(question.root)-1;
    return question.notes.map(note=>{let midi=base+getNoteIndex(note);while(midi<=previous)midi+=12;previous=midi;return midi;});
}
