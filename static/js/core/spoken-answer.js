const vocabularyURL=new URL('../../data/spoken-note-names.json',import.meta.url);
const vocabulary=vocabularyURL.protocol==='file:'?JSON.parse(await(await import('node:fs/promises')).readFile(vocabularyURL,'utf8')):await(await fetch(vocabularyURL)).json();
function noteLetter(word){return vocabulary.aliases[word] || (/^[a-g][a-z]*$/.test(word)?word[0]:null);}
// Fixed answer vocabulary, independent of the question and its expected answer.
const roots = {a:9,b:11,c:0,d:2,e:4,f:5,g:7};
const normalize = text => String(text ?? '')
    .replace(/\b([A-Ga-g])(bb|b)(?=\s|[.,!?;]|$)/g,(_,letter,flats)=>letter+' '+(flats==='bb'?'double flat':'flat'))
    .replace(/##|𝄪/g,' double sharp').replace(/𝄫/g,' double flat')
    .toLowerCase().replace(/[.,!?;]/g,' ').replace(/[-–]/g,' ').replace(/♯|#/g,' sharp').replace(/♭/g,' flat').replace(/\s+/g,' ').trim();
// Bounded spelling approximation for ASR's accidental word, never the note or expected answer.
function editDistance(a,b) {
    let row=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=0;i<a.length;i++) {
        const next=[i+1];
        for(let j=0;j<b.length;j++) next.push(Math.min(next[j]+1,row[j+1]+1,row[j]+(a[i]===b[j]?0:1)));
        row=next;
    }
    return row[b.length];
}
function accidental(word) {
    if (!word || ['sharp','flat','natural'].includes(word)) return word || '';
    const value=word.replace(/s$/,'');
    const sharp=editDistance(value,'sharp');
    const flat=editDistance(value,'flat');
    // Preserve recognizable beginnings; don't turn arbitrary second words into accidentals.
    const sharpMatch=value.startsWith('sh') && sharp<=2;
    const flatMatch=(value.startsWith('fl') && flat<=2) || (value.startsWith('f') && flat<=1);
    if(sharpMatch && !flatMatch) return 'sharp';
    if(flatMatch && !sharpMatch) return 'flat';
    return null;
}
function correctedAnswer(text) {
    // Keep only the final revision in a single spoken answer.
    return normalize(text).split(/\bno\b/).at(-1).trim();
}
function candidates(text) {
    const value=correctedAnswer(text).replace(/^(?:my answer is|the answer is|answer|note|it's|it is) /,'');
    // Confirmation words must never accidentally grade as notes (e.g. "correct" as C).
    if (parseConfirmation(value) !== null || command(value) || /^(?:double )?(?:sharp|flat|natural)$/.test(value)) return [];
    const match=/^([a-z]+)(?: (?:(double) )?([a-z]+))?$/.exec(value);
    if (!match) return [];
    const letter=noteLetter(match[1]), modifier=accidental(match[3]);
    if(!letter)return [];
    if (modifier === null || (match[2]&&(!modifier||modifier==='natural'))) return [];
    const steps=match[2]?2:1;
    const offset=(modifier==='sharp'?1:modifier==='flat'?-1:0)*steps;
    return [{note:(roots[letter]+offset+12)%12,label:`${letter.toUpperCase()} ${match[2]?'double ':''}${modifier}`.trim(),spelling:letter.toUpperCase()+(modifier==='sharp'?'#':modifier==='flat'?'b':'').repeat(steps),score:0}];
}
function command(text) {
    const value=normalize(text);
    if(/^(next|next question|continue)$/.test(value)) return {command:'next'};
    if(/^(repeat|repeat question|say again)$/.test(value)) return {command:'repeat'};
    if(/^(pause|stop|stop listening)$/.test(value)) return {command:'pause'};
    return null;
}
export function parseSpokenAnswer(text) {
    const cmd=command(correctedAnswer(text)); if(cmd) return cmd;
    const matches=candidates(text), best=matches[0];
    return best?.score===0 ? {note:best.note} : null;
}
export function resolveSpokenAlternatives(alternatives,{preserveSpelling=false}={}) {
    const result=(candidate,confirm=false)=>({...confirm?{confirm:candidate.note,label:candidate.label}:{note:candidate.note},...preserveSpelling?{spelling:candidate.spelling}:{}});
    const first=alternatives[0]?.transcript;
    // Never resurrect an abandoned answer from a recognition alternative.
    if (/\bno\b/.test(normalize(first))) {
        alternatives = alternatives.filter(a => /\bno\b/.test(normalize(a.transcript)));
        if (!candidates(first).length) return null;
    }
    const cmd=command(correctedAnswer(first));
    if(cmd) return cmd;
    const ranked=alternatives.map(a=>candidates(a.transcript));
    const top=ranked[0]?.[0];
    if(!top) {
        const lower=ranked.slice(1).flat().filter(c=>c.score===0);
        return lower.length && lower.every(c=>c.note===lower[0].note&&(!preserveSpelling||c.spelling===lower[0].spelling)) ? result(lower[0],true) : null;
    }
    // Equal phonetic matches cannot be resolved safely, even with only one transcript.
    if(ranked[0].some(c=>c.note!==top.note && c.score===top.score)) return null;
    const conflict=ranked.slice(1).some(list=>list[0] && list[0].note!==top.note && list[0].score<=top.score);
    return top.score===0 && !conflict ? result(top) : result(top,true);
}
export function parseConfirmation(text) {
    const value=normalize(text);
    if(/^(yes|yeah|yep|correct|that's right)$/.test(value)) return true;
    if(/^(no|nope|incorrect|that's wrong)$/.test(value)) return false;
    return null;
}

/** Parse an ordered phrase without consulting the expected answer. */
export function parseSpokenSequence(text) {
    // Expand runs before normalization so uppercase BB remains two B notes,
    // while written Bb/Bbb retains its established accidental spelling.
    const expanded=String(text ?? '').replace(/\b[A-Ga-g]{2,}\b/g,token=>{
        if (/^[A-G]{2,}$/.test(token)) return [...token].join(' ');
        if (vocabulary.aliases[token.toLowerCase()] || /^[A-Ga-g]b{1,2}$/.test(token)) return token;
        return [...token].join(' ');
    });
    const value=correctedAnswer(expanded).replace(/^(?:my answer is|the answer is|answer|note|it's|it is) /,'');
    if(command(value)||parseConfirmation(value)!==null)return null;
    const words=value.split(' '), notes=[];
    for(let i=0;i<words.length;){
        const start=i++;
        if(!noteLetter(words[start])||['and','double','flat'].includes(words[start]))return null;
        if(words[i]==='double'){i++;if(!['sharp','flat'].includes(accidental(words[i])))return null;i++;}
        else if(words[i]&&accidental(words[i])!==null)i++;
        const note=candidates(words.slice(start,i).join(' '))[0];
        if(!note)return null;
        notes.push({note:note.note,spelling:note.spelling});
        if(words[i]==='and'){i++;if(i===words.length)return null;}
    }
    return notes.length>1&&notes.length<=15?notes:null;
}
export function resolveSpokenSequence(alternatives){
    // Grade exactly the displayed, top-ranked transcript. Hidden alternatives
    // must not veto a valid phrase or change its notes/spelling.
    return parseSpokenSequence(alternatives[0]?.transcript);
}
