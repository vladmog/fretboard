/** A drop-two voicing lowers the second-highest close-position tone one octave. */
export function isDropTwo(pitches) {
    if (pitches.length < 3 || pitches.length > 4 || new Set(pitches.map(n=>n%12)).size!==pitches.length) return false;
    const sorted=[...pitches].sort((a,b)=>a-b);
    const lifted=sorted[0]+12;
    const restored=[lifted,...sorted.slice(1)].sort((a,b)=>a-b);
    return restored.at(-1)-restored[0]<12 && restored.at(-2)===lifted;
}
