export const chordSizes=await fetch(new URL('../../data/scale-chord-sizes.json',import.meta.url)).then(r=>r.json());
export const chordSizeName=count=>chordSizes.find(s=>s.count===count)?.name || 'triad';
export function selectedChordSize(settings){
    if(chordSizes.some(s=>s.count===settings.chordSize))return settings.chordSize;
    return (Array.isArray(settings.chordSizes)?settings.chordSizes:[]).find(n=>chordSizes.some(s=>s.count===n)) || 3;
}
export function renderChordSizes(host,settings,save){
    const group=document.createElement('label');group.className='game-setting-group';group.textContent='Chord size';
    const select=document.createElement('select');select.className='game-setting-select';select.setAttribute('aria-label','Chord size');
    for(const size of chordSizes){const option=document.createElement('option');option.value=size.count;option.textContent=size.label;select.append(option);}
    select.value=selectedChordSize(settings);
    select.addEventListener('change',()=>{settings.chordSize=Number(select.value);settings.chordSizes=[settings.chordSize];save();});
    group.append(select);host.append(group);
    const hint=document.createElement('p');hint.className='settings-hint';hint.textContent='Enter the chord in stacked-thirds order. Audio accepts one note at a time in any octave.';host.append(hint);
}
