import {degreePatternOptions,parseDegreePatterns} from '../core/degree-patterns.js';
export function renderDegreePatternSettings(body,settings,save,refresh){
 const label=document.createElement('label');label.className='game-setting-label';label.textContent='Mode ';
 const select=document.createElement('select');select.setAttribute('aria-label','Degree counting mode');
 for(const [value,text]of [['single','Single Degree'],['patterns','Degree Patterns']]){const o=document.createElement('option');o.value=value;o.textContent=text;select.append(o);}
 select.value=settings.mode;select.addEventListener('change',()=>{settings.mode=select.value;save();refresh();});label.append(select);body.append(label);
 if(settings.mode!=='patterns')return;
 for(const pattern of degreePatternOptions.presets){
  const id=pattern.join('-'),row=document.createElement('label'),input=document.createElement('input');row.className='note-region-limit-toggle';input.type='checkbox';input.checked=settings.patterns.includes(id);
  input.addEventListener('change',()=>{settings.patterns=input.checked?[...settings.patterns,id]:settings.patterns.filter(p=>p!==id);save();});
  row.append(input,document.createTextNode(pattern.join('–')));body.append(row);
 }
 const custom=document.createElement('label');custom.className='game-setting-label degree-pattern-custom';custom.textContent='Custom patterns';
 const field=document.createElement('textarea');field.rows=3;field.placeholder='1 3 5\n1 4 5';field.value=settings.customPatterns.map(p=>p.join(' ')).join('\n');field.setAttribute('aria-label','Custom degree patterns');
 const hint=document.createElement('p');hint.className='settings-hint';hint.textContent='One pattern per line. Use 2–7 numbers, each from 1 to 7.';
 field.addEventListener('change',()=>{const parsed=parseDegreePatterns(field.value);field.setCustomValidity(parsed===null?'Use 2–7 degrees from 1 to 7 per line.':'');if(parsed===null){hint.textContent='Invalid pattern. Use 2–7 degrees from 1 to 7 per line.';return;}settings.customPatterns=parsed;save();hint.textContent='Custom patterns saved.';});
 custom.append(field);body.append(custom,hint);
}
