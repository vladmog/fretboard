const clone = value => JSON.parse(JSON.stringify(value));
export const cleanGauntletName = value => typeof value==='string' ? value.trim().slice(0,80) : '';
export function sanitizeGauntletSequence(sequence, ids, fretboardDefaults={}, degreeDefaults={}) {
    return (Array.isArray(sequence)?sequence:[]).filter(row=>row && ids.includes(row.game)).slice(0,30).map(row=>({
        game:row.game, name:cleanGauntletName(row.name),
        seconds:Math.max(6,Math.min(3600,Math.round(Number(row.seconds)||60))),
        settings:row.game==='scale-degree-counting' ? {...clone(row.settings && typeof row.settings==='object' && !Array.isArray(row.settings)?row.settings:degreeDefaults),mode:row.settings?.mode==='patterns'?'patterns':'single'} : row.game==='fretboard-drills' ? {...clone(row.settings && typeof row.settings==='object' && !Array.isArray(row.settings)?row.settings:fretboardDefaults),mode:row.settings?.mode==='chord-inversions'?'chord-inversions':'note-finding'} : row.settings && typeof row.settings==='object' && !Array.isArray(row.settings) ? clone(row.settings) : undefined
    }));
}
export function saveGauntletRoutine(settings, asNew=false, makeId=()=>`routine-${Date.now()}-${Math.random().toString(36).slice(2)}`) {
    const existing=!asNew && settings.routines.find(routine=>routine.id===settings.routineId);
    const routine={id:existing?.id || makeId(),name:cleanGauntletName(settings.name)||'Untitled gauntlet',sequence:clone(settings.sequence)};
    if(existing) settings.routines[settings.routines.indexOf(existing)]=routine;
    else settings.routines.push(routine);
    settings.routineId=routine.id;settings.name=routine.name;
    return routine;
}
export function loadGauntletRoutine(settings,id) {
    const routine=settings.routines.find(item=>item.id===id);
    if(!routine)return false;
    settings.routineId=routine.id;settings.name=routine.name;settings.sequence=clone(routine.sequence);
    return true;
}
