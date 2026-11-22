/** Reorder circle positions without changing note identities or answer state. */
export function circleSlot(pitch,settings){return ((pitch*(settings.circleLayout==='fifths'?7:1))%12+12)%12;}
export function circleAngle(pitch,settings){return (circleSlot(pitch,settings)*30-90)*Math.PI/180;}
const circles=new WeakMap();
export function registerCircleLayout(svg,groups,center,settings){
    circles.set(svg,{groups,center});svg.dataset.gameCircleLayout='true';
    updateSvg(svg,settings);
}
function updateSvg(svg,settings){
    const info=circles.get(svg);if(!info)return;
    svg.setAttribute('aria-label',settings.circleLayout==='fifths'?'Circle of fifths':'Chromatic circle');
    info.groups.forEach((g,pitch)=>{
        const rotation=(circleSlot(pitch,settings)-pitch)*30;
        g.setAttribute('transform',`rotate(${rotation} ${info.center} ${info.center})`);
        for(const text of g.querySelectorAll('text'))text.setAttribute('transform',`rotate(${-rotation} ${text.getAttribute('x')} ${text.getAttribute('y')})`);
    });
}
export function renderCircleLayoutSetting(body,settings,save,refresh=()=>{}){
    const label=document.createElement('label');label.className='game-setting-label';label.textContent='Circle layout ';
    const select=document.createElement('select');select.className='game-setting-select';select.setAttribute('aria-label','Circle layout');
    for(const [value,name]of [['chromatic','Chromatic circle'],['fifths','Circle of fifths']]){
        const option=document.createElement('option');option.value=value;option.textContent=name;select.append(option);
    }
    select.value=settings.circleLayout==='fifths'?'fifths':'chromatic';
    select.addEventListener('change',()=>{
        settings.circleLayout=select.value;save();
        document.querySelectorAll('#game-content [data-game-circle-layout]').forEach(svg=>updateSvg(svg,settings));
        refresh();
    });
    label.append(select);body.append(label);
}
