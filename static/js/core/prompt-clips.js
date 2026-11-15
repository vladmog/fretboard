// Compile an entire prompt or fall back as a whole; never omit unknown words.
const numbers='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen'.split(' ');
export function compilePrompt(text, entries) {
    const normalized=String(text).toLowerCase().replace(/\b\d+\b/g,n=>numbers[Number(n)]||n).replace(/-/g,' ');
    const chunks=normalized.split(/([.!?,;:\n]+)/);
    const phrases=Object.keys(entries).sort((a,b)=>b.length-a.length);
    const result=[];let pause=0;
    for(const chunk of chunks){
        if(/^[.!?,;:\n]+$/.test(chunk)){pause=chunk.includes('\n\n')?450:chunk.includes('\n')?100:50;continue;}
        let rest=chunk.trim().replace(/\s+/g,' ');
        while(rest){
            const phrase=phrases.find(p=>rest===p||rest.startsWith(p+' '));
            if(!phrase)return null;
            result.push({file:entries[phrase],pauseMs:pause});pause=0;
            rest=rest.slice(phrase.length).trim();
        }
    }
    return result.length?result:null;
}
