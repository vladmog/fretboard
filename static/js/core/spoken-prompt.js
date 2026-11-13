// Keep spoken questions concise across system speech and bundled recordings.
export function spokenPrompt(text){
    return String(text||'').replace(/\bnatural\s+minor\b/gi,'minor')
        .replace(/\bfind\s+(?:the\s+)?/gi,'')
        .replace(/[ \t]+/g,' ').trim();
}
