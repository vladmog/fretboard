import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync(new URL('../docs/triad-map-analysis/landmarks.json',import.meta.url)));
const median=a=>{const s=[...a].sort((a,b)=>a-b);return s[Math.floor(s.length/2)];};
const offsets=data.groups.map(g=>g.copies.map(([x,y])=>[x-g.center[0],y-g.center[1]]));
const scaleX=median(offsets.flatMap(group=>group.map((p,i)=>p[0]/data.nominalGrid[i][0])));
const scaleY=median(offsets.flatMap(group=>group.map((p,i)=>p[1]/data.nominalGrid[i][1])));
const mod=n=>(n%12+12)%12;
const lines=['# Handwritten triad chart: measured anchor geometry','',data.method,'',`Robust fitted grid: ${scaleX.toFixed(2)} px per horizontal step; ${scaleY.toFixed(2)} px per vertical step. This is a fit to annotated landmarks, not an automatic measurement of paper dots.`,'','| Slot | Median pixel offset | Candidate grid offset | Pitch change if one continuous fourths fretboard |','|---|---|---|---|'];
data.slots.forEach((slot,i)=>{const dx=median(offsets.map(g=>g[i][0])),dy=median(offsets.map(g=>g[i][1]));const [f,s]=data.nominalGrid[i];lines.push(`| ${slot} | ${dx}, ${dy} | ${f}, ${s} | ${mod(f-5*s)} semitones |`);});
lines.push('','## Residuals against the common anchor template','');
for(let j=0;j<data.groups.length;j++){
 const group=data.groups[j];lines.push(`Anchor ${group.anchor}:`);
 offsets[j].forEach(([x,y],i)=>{const [f,s]=data.nominalGrid[i];const error=Math.hypot(x-f*scaleX,y-s*scaleY);lines.push(`- ${data.slots[i]}: residual ${error.toFixed(1)} px${error>6?' (outside approximate annotation tolerance)':''}`);});
}
lines.push('','## Central unboxed voicings','');
const tones={'1':0,'3':4,'5':7};
for(const g of data.groups){const notes=g.centralTones.map(p=>{const f=Math.round((p.xy[0]-g.center[0])/scaleX),s=Math.round((p.xy[1]-g.center[1])/scaleY);const correct=mod(tones[g.anchor]+f-5*s)===tones[p.degree];if(!correct)throw Error('Central voicing fails independent fourths tuning check');return `${p.degree} at (${f}, ${s})`;});lines.push(`- Anchor ${g.anchor}: ${notes.join('; ')}. Verified against fourths tuning.`);}
lines.push('','## Conclusion','','The surrounding anchor template is approximately x = +/-1, y = +/-4 for the three-string boxes, and x = +/-4, y = +/-1 for the two-string boxes. The boxes must be constructed outward from these anchors, not centered in equal-sized cells. The root-centered left pair is a measurable exception (about one extra horizontal step).','','The repeated labels are not all literal unisons on one continuous fourths-tuned fretboard under these coordinates. Literal same-pitch-class positions obey (fret offset - 5 * downward string offset) modulo 12 = 0. Confirm whether these are schematic copies separated by whitespace before replacing the app geometry.','','The center itself also contains the other two chord tones. Its bass note depends on the chosen anchor: root-centered has fifth in bass; third-centered has root in bass; fifth-centered has third in bass. A second inversion has multiple fretboard voicings.','',...data.caveats.map(c=>'- '+c));
fs.writeFileSync(new URL('../docs/triad-map-analysis/report.md',import.meta.url),lines.join('\n')+'\n');
// Annotated, scalable evidence graphic. Original image is referenced, not copied into repository.
const colors=['#c62828','#1565c0','#00815e'];
let svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="40 340 1180 260"><rect x="40" y="340" width="1180" height="260" fill="white"/>`;
data.groups.forEach((g,j)=>{const [cx,cy]=g.center;svg+=`<circle cx="${cx}" cy="${cy}" r="10" fill="${colors[j]}"/><text x="${cx}" y="${cy+4}" fill="white" text-anchor="middle">${g.anchor}</text>`;g.copies.forEach(([x,y],i)=>{svg+=`<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="${colors[j]}" stroke-opacity=".3"/><circle cx="${x}" cy="${y}" r="4" fill="${colors[j]}"/><text x="${x}" y="${y-7}" font-size="9" text-anchor="middle">${i+1}</text>`;});});
svg+='</svg>';fs.writeFileSync(new URL('../docs/triad-map-analysis/anchors.svg',import.meta.url),svg);
console.log(lines.slice(0,16).join('\n'));
