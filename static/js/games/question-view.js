/** Retire the old SVG before mounting the next round, including fixed-position circles. */
export function retireQuestionView(content, previous) {
    if (previous?.svg) {
        previous.svg.style.visibility = 'hidden';
        previous.svg.replaceChildren();
    }
    content.replaceChildren();
    // Flush the empty layout so WebKit drops the previous fixed SVG paint layer.
    content.getBoundingClientRect();
}
