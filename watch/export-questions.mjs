// Generate the watch bank from the app's existing theory, not a second theory implementation.
import {writeFileSync} from 'node:fs';
import {CHROMATIC_NOTES, INTERVALS, buildChord, getNoteIndex} from '../static/js/core/music-theory.js';
import {APP_VERSION} from '../static/js/app/version.js';
const questions=[];
for(const root of CHROMATIC_NOTES){
 for(const interval of ['b2','2','b3','3','4','b5','5','b6','6','b7','7'])
  questions.push({mode:'Intervals',root,prompt:interval,answers:[(getNoteIndex(root)+INTERVALS[interval])%12]});
 for(const type of ['maj','min','dim','maj7','min7','7','dim7','min7b5']){
  const chord=buildChord(root,type);
  questions.push({mode:'Chords',root,prompt:chord.name,answers:chord.notes.map(getNoteIndex)});
 }
}
const letters=['C','D','E','F','G','A','B'];
for(let i=0;i<7;i++)for(const pattern of [[1,3,5],[1,3,5,7],[1,4,5]])
 questions.push({mode:'Degree patterns',root:letters[i],prompt:pattern.join(' · '),answers:pattern.map(n=>getNoteIndex(letters[(i+n-1)%7]))});
writeFileSync(new URL('./Resources/questions.json',import.meta.url),JSON.stringify(questions));
writeFileSync(new URL('./Resources/version.txt',import.meta.url),APP_VERSION);
console.log(`Exported ${questions.length} questions, version ${APP_VERSION}`);
