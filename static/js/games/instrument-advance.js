// Audio emits a note onset, then may emit a fused position for that same pluck.
// A pluck used to advance must never also answer the newly displayed question.
export function createInstrumentAdvanceGate() {
    let skipPosition = false;
    return (event, advance) => {
        if (event.type === 'note') {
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
