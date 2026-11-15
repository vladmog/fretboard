import {voiceBenchmarkCases,scoreVoiceTrial,summarizeVoiceTrials} from '../core/voice-benchmark.js';
import {APP_VERSION} from '../app/version.js';
export function createVoiceBenchmarkPanel(engine){
 const el=(tag,text='')=>{const e=document.createElement(tag);e.textContent=text;return e;};
 const root=el('details'),title=el('summary','Guided recognition check');root.append(title);
 const info=el('p','Read the phrase shown, then tap Next after the result. The target never influences recognition. Skip records a missed attempt. Timing includes your wait before speaking. Reports contain transcripts, not recordings.');
 const target=el('p'),outcome=el('p'),next=el('button','Start guided check'),skip=el('button','Skip / no result'),share=el('button','Export results'),output=el('textarea');
 output.readOnly=true;output.hidden=true;output.setAttribute('aria-label','Recognition benchmark report');
 for(const button of [next,skip,share]){button.type='button';button.className='game-setting-btn';}
 let index=-1,recorded=false,rows=[];
 const refresh=()=>{target.textContent=index<0?'45 phrases: letters, accidentals, sequences, and non-answers.':index>=voiceBenchmarkCases.length?'Check complete. Export results to compare runs.':`${index+1} / ${voiceBenchmarkCases.length} — Say: ${voiceBenchmarkCases[index].say}`;next.textContent=index<0||index>=voiceBenchmarkCases.length?'Start guided check':'Next';skip.disabled=index<0||recorded||index>=voiceBenchmarkCases.length;};
 function record(data){
  if(index<0||index>=voiceBenchmarkCases.length||recorded)return;
  const item=voiceBenchmarkCases[index],score=scoreVoiceTrial(item.expected,data);
  rows.push({...item,...score,transcript:data.transcript||'',alternatives:data.alternatives||[],listenToFinalMs:data.listenToFinalMs??null,skipped:data.skipped===true});recorded=true;
  const totals=summarizeVoiceTrials(rows);outcome.textContent=`${data.skipped?'Skipped':score.exact?'Matched':'Did not match'} — ${totals.exact} of ${totals.attempts} matched. Tap Next when ready.`;refresh();
 }
 next.addEventListener('click',()=>{if(index>=0&&index<voiceBenchmarkCases.length&&!recorded)record({skipped:true});if(index<0||index>=voiceBenchmarkCases.length){rows=[];index=0;}else index++;recorded=false;outcome.textContent='';refresh();});
 skip.addEventListener('click',()=>record({skipped:true}));
 share.addEventListener('click',async()=>{const text=JSON.stringify({schema:1,appVersion:APP_VERSION,engine:engine(),createdAt:new Date().toISOString(),timingDefinition:'listening start to final transcript, includes user reaction and utterance; not recognition latency',summary:summarizeVoiceTrials(rows),trials:rows},null,2);output.value=text;output.hidden=false;try{await navigator.clipboard.writeText(text);outcome.textContent='Report copied.';}catch{outcome.textContent='Select and copy the report below.';}});
 root.append(info,target,outcome,next,skip,share,output);refresh();return {element:root,record};
}
