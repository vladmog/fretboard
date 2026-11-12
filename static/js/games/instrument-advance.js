// Audio emits a note onset, then may emit a fused position for that same pluck.
// A pluck used to advance must never also answer the newly displayed question.
export function createInstrumentAdvanceGate() {
    let skipPosition = false;
    return (event, advance, repeat = () => false) => {
        if (event.type === 'note') {
            if(event.instrument==='bass' && event.midi===62){
                skipPosition=true;
                return repeat() ? 'repeated' : 'repeat-unavailable';
            }
            skipPosition = advance();
            return skipPosition ? 'advanced' : null;
        }
        if (event.type === 'next') {
            skipPosition = true;
            return advance() ? 'advanced' : 'not-ready';
        }
        if (event.type === 'position' && skipPosition) return 'ignored-position';
        return null;
    };
}
