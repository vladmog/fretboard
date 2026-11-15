const url=new URL('../../data/voice-benchmark.json',import.meta.url);
export const voiceBenchmarkCases=url.protocol==='file:'?JSON.parse(await(await import('node:fs/promises')).readFile(url,'utf8')):await(await fetch(url)).json();
// Expected text is used only after recognition, never as recognizer context.
export function scoreVoiceTrial(expected,data){
 const actual=data.sequence?.map(note=>note.spelling)||(data.answer?.note!==undefined?[data.answer.spelling]:[]);
 const exact=!data.skipped&&actual.length===expected.length&&actual.every((note,i)=>note===expected[i]);
 return {actual,exact,miss:expected.length>0&&actual.length===0,falseAccept:expected.length===0&&actual.length>0};
}
export function summarizeVoiceTrials(rows){
 return {attempts:rows.length,exact:rows.filter(r=>r.exact).length,misses:rows.filter(r=>r.miss).length,falseAccepts:rows.filter(r=>r.falseAccept).length,
  substitutions:rows.filter(r=>!r.exact&&!r.miss&&!r.falseAccept).length};
}
