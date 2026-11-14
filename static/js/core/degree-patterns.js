import {DEGREE_LETTERS,degreeQuestions} from './degree-counting.js';
const url=new URL('../../data/degree-patterns.json',import.meta.url);
export const degreePatternOptions=url.protocol==='file:'?JSON.parse(await(await import('node:fs/promises')).readFile(url,'utf8')):await(await fetch(url)).json();
export function validDegreePattern(value){return Array.isArray(value)&&value.length>=2&&value.length<=7&&value.every(n=>Number.isInteger(n)&&n>=1&&n<=7);}
export function parseDegreePatterns(text){
 const lines=String(text).trim().split(/[;\n]+/).map(s=>s.trim()).filter(Boolean);
 if(lines.length>12)return null;
 const patterns=lines.map(s=>s.split(/[\s,–-]+/).filter(Boolean).map(Number));
 return patterns.every(validDegreePattern)?patterns:null;
}
export function sanitizeDegreeSettings(s){
 s.mode=s.mode==='patterns'?'patterns':'single';
 s.patterns=(Array.isArray(s.patterns)?s.patterns:degreePatternOptions.defaults).filter(id=>degreePatternOptions.presets.some(p=>p.join('-')===id));
 s.customPatterns=(Array.isArray(s.customPatterns)?s.customPatterns:[]).filter(validDegreePattern).slice(0,12);
 s.showColors=s.showColors===true;s.showLabels=s.showLabels!==false;s.showDegrees=s.showDegrees===true;
 return s;
}
export function degreePatternQuestions(settings){
 if(settings.mode!=='patterns')return degreeQuestions().map(q=>({...q,degrees:[q.degree],answers:[q.answer],id:q.root+q.degree}));
 const patterns=[...degreePatternOptions.presets.filter(p=>settings.patterns.includes(p.join('-'))),...settings.customPatterns];
 const unique=[...new Map(patterns.map(p=>[p.join('-'),p])).values()];
 return DEGREE_LETTERS.flatMap((root,index)=>unique.map(degrees=>({root,degrees,answers:degrees.map(n=>DEGREE_LETTERS[(index+n-1)%7]),id:root+degrees.join('-')})));
}
