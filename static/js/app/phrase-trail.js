import {phraseChord} from '../core/phrase-chord.js';
import {CHROMATIC_NOTES,getNoteName} from '../core/music-theory.js';
import {getMarkerColor} from './marker-colors.js';
import {circlePoint} from './circle-order.js';
import {state} from './state.js';
import * as Theory from '../core/music-theory.js';
const intervals=['1','b2','2','b3','3','4','b5','5','b6','6','b7','7'];
const ns='http://www.w3.org/2000/svg';
let panel,svg,marker,trailLayer,caption,rootSelect,frame=0,lastMidi=null,current=null,back;
let trail=[],recentNotes=[],chordReadout,audioListening=false;
export function setPhraseListening(value){
    audioListening=value===true;
    if(caption && lastMidi===null)caption.textContent=audioListening?'':'Start audio in Settings, then play one note at a time.';
}
const node=(tag,attrs={})=>{const n=document.createElementNS(ns,tag);for(const [key,value]of Object.entries(attrs))n.setAttribute(key,value);return n;};
export function phraseTrailVisible(){return !!panel&&!panel.hidden;}
function draw(){
    cancelAnimationFrame(frame);svg.replaceChildren();
    describeChord();
    trailLayer=node('g',{class:'phrase-trail-lines','pointer-events':'none'});svg.append(trailLayer);paintTrail();
    const root=Number(rootSelect.value);
    for(let pitch=0;pitch<12;pitch++){
        const [x,y]=circlePoint(pitch,76,false),interval=intervals[(pitch-root+12)%12],color=getMarkerColor(interval);
        const group=node('g',{'data-pitch':pitch,'aria-label':`${getNoteName(pitch)}: ${interval}`});
        const circle=node('circle',{cx:x,cy:y,r:15,fill:color.fill,stroke:color.border,'stroke-width':1.5});
        const text=node('text',{x,y:y-2,'text-anchor':'middle',fill:color.text,'font-size':8});text.textContent=getNoteName(pitch);
        const degree=node('text',{x,y:y+8,'text-anchor':'middle',fill:color.text,'font-size':8});degree.textContent=interval;
        group.append(circle,text,degree);svg.append(group);
    }

    marker=node('circle',{class:'phrase-trail-marker',r:18,fill:'none',stroke:'#111','stroke-width':3,'pointer-events':'none',visibility:'hidden'});svg.append(marker);
    if(lastMidi!==null){current=circlePoint(lastMidi%12,76,false);place(current);describe(lastMidi);}
}
function paintTrail(){
    if(!trailLayer)return;
    trailLayer.replaceChildren();
    trail.forEach(([from,to],index)=>{
        const age=trail.length-1-index;
        const stroke=age===0?'#222':age===1?'#777':'#bdbdbd';
        trailLayer.append(node('line',{class:'phrase-trail-connector',x1:from[0],y1:from[1],x2:to[0],y2:to[1],stroke,'stroke-width':1.8,'data-age':age}));
    });
}
function place(point){marker.setAttribute('cx',point[0]);marker.setAttribute('cy',point[1]);marker.setAttribute('visibility','visible');}
function describeChord(){
    if(!chordReadout)return;
    const {recent,matches}=phraseChord(recentNotes,Number(rootSelect.value));
    chordReadout.replaceChildren();
    const notes=document.createElement('div');notes.className='phrase-trail-recent';
    notes.textContent=recent.length?`Last ${recent.length} notes: ${recent.map(midi=>`${getNoteName(midi%12)}${Math.floor(midi/12)-1}`).join(' → ')}`:'Play at least three notes to identify a chord or shell.';
    chordReadout.append(notes);
    if(recent.length<3)return;
    if(!matches.length){const text=document.createElement('div');text.textContent='No chord or seventh-shell match';chordReadout.append(text);return;}
    for(const chord of matches){
        const text=document.createElement('div');
        text.textContent=`${chord.symbol}${chord.shell?' (shell · fifth omitted)':''} · ${chord.name} · Root degree ${intervals[chord.degree]} of ${getNoteName(Number(rootSelect.value))}`;
        chordReadout.append(text);
    }
}
function describe(midi){caption.textContent=`${getNoteName(midi%12)}${Math.floor(midi/12)-1} · ${intervals[(midi%12-Number(rootSelect.value)+12)%12]} above ${getNoteName(Number(rootSelect.value))}`;}
export function showPhraseNote(midi){
    if(!phraseTrailVisible()||!Number.isInteger(midi))return;
    recentNotes.push(midi);recentNotes=recentNotes.slice(-4);describeChord();
    describe(midi);
    if(lastMidi===midi)return;
    const previousMidi=lastMidi;
    lastMidi=midi;
    const to=circlePoint(midi%12,76,false),from=current||to;
    cancelAnimationFrame(frame);
    if(previousMidi!==null && previousMidi%12!==midi%12){
        trail.push([circlePoint(previousMidi%12,76,false),to]);trail=trail.slice(-3);paintTrail();
    }
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start=performance.now(),duration=reduced?0:25;
    function animate(now){
        const t=duration?Math.min(1,(now-start)/duration):1;
        current=[from[0]+(to[0]-from[0])*t,from[1]+(to[1]-from[1])*t];place(current);
        if(t<1)frame=requestAnimationFrame(animate);
    }
    animate(start);
}
export function clearPhraseNote(){
    cancelAnimationFrame(frame);lastMidi=null;current=null;trail=[];recentNotes=[];paintTrail();describeChord();
    if(marker)marker.setAttribute('visibility','hidden');
    setPhraseListening(audioListening);
}
export function showPhraseTrail(onBack){
    if(!panel){
        panel=document.createElement('section');panel.id='phrase-trail';
        const header=document.createElement('header');
        back=document.createElement('button');back.type='button';back.textContent='← Back';
        const title=document.createElement('h1');title.textContent='Phrase Trail';
        const settings=document.createElement('button');settings.type='button';settings.textContent='Settings';settings.addEventListener('click',()=>document.getElementById('app-settings').showPopover());
        const label=document.createElement('label');label.textContent='Root ';rootSelect=document.createElement('select');rootSelect.setAttribute('aria-label','Phrase Trail root');
        CHROMATIC_NOTES.forEach((name,i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=getNoteName(i);rootSelect.append(option);});rootSelect.addEventListener('change',draw);label.append(rootSelect);
        header.append(back,title,settings,label);
        const stage=document.createElement('div');stage.className='phrase-trail-stage';
        svg=node('svg',{viewBox:'0 0 200 200',role:'img','aria-label':'Chromatic circle with intervals relative to the selected root'});stage.append(svg);
        caption=document.createElement('p');caption.className='phrase-trail-caption';
        chordReadout=document.createElement('div');chordReadout.className='phrase-trail-chord';chordReadout.setAttribute('aria-live','polite');
        panel.append(header,stage,caption,chordReadout);document.body.append(panel);
    }
    rootSelect.value=String(Theory.getNoteIndex(state.root));
    back.onclick=onBack;document.querySelector('.app-container').hidden=true;panel.hidden=false;clearPhraseNote();draw();back.focus();
}
export function hidePhraseTrail(){if(panel)panel.hidden=true;cancelAnimationFrame(frame);document.querySelector('.app-container').hidden=false;}
