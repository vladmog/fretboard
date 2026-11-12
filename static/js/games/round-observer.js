// Optional session observer. Individual games remain usable on their own.
let observer = null;
let grade = null;
export function observeRounds(next) { observer = next; grade = null; }
export function beginObservedRound() {
    const listener = observer;
    let scored = false;
    listener?.({type:'presented'});
    const finish = correct => {
        if (scored || listener !== observer) return;
        scored = true;
        listener?.({type:'answered', correct:!!correct});
    };
    grade = finish;
    return finish;
}
export function scoreObservedRound(correct) { grade?.(correct); }
