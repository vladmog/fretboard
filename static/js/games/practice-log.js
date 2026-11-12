import { beginObservedRound } from './round-observer.js';
import { createStatsStore } from './storage.js';
const store = createStatsStore();
/** Log the first graded attempt once per question, including mistakes.
 * Retries remain playable without inflating the question count. */
export function beginPracticeQuestion(game, path) {
    const finishObserved = beginObservedRound();
    const started = Date.now();
    let logged = false;
    return correct => {
        if (logged) return;
        finishObserved(correct);
        store.commitSession(game, [{path, correct: !!correct, timeMs: Math.max(0, Date.now() - started)}]);
        logged = true;
    };
}
