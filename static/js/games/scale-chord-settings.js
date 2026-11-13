export const chordSizes=await fetch(new URL('../../data/scale-chord-sizes.json',import.meta.url)).then(r=>r.json());
export const chordSizeName=count=>chordSizes.find(s=>s.count===count)?.name || 'triad';
export function renderChordSizes(host,settings,save){
    const group=document.createElement('section');group.className='game-setting-group';
    const title=document.createElement('p');title.className='game-setting-label';title.textContent='Chord sizes';group.append(title);
    for(const size of chordSizes){
        const label=document.createElement('label');label.style.display='block';
        const input=document.createElement('input');input.type='checkbox';input.checked=(settings.chordSizes||[3]).includes(size.count);
        input.addEventListener('change',()=>{
            const selected=new Set(settings.chordSizes||[3]);
            input.checked?selected.add(size.count):selected.delete(size.count);
            settings.chordSizes=[...selected].sort((a,b)=>a-b);save();
        });label.append(input,' '+size.label);group.append(label);
    }
    const hint=document.createElement('p');hint.className='settings-hint';
    hint.textContent='Stack thirds from the selected scale degree. Enter root, third, fifth, then seventh, ninth, eleventh and thirteenth as requested. Audio accepts any octave.';
    group.append(hint);host.append(group);
}
