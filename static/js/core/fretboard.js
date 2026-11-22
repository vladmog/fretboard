import {drawOctaveShading} from './octave-shading.js';
import {contextMarkerColors} from './context-marker-colors.js';
import {drawFretboardMovement} from './fretboard-movement.js';
import { quarterTurnPoint } from './svg-quarter-turn.js';
import { getNoteAt } from './music-theory.js';
/**
 * Fretboard SVG Rendering Module
 * Renders an interactive guitar fretboard using raw SVG
 * Brutalist black-on-white aesthetic
 */

// Style objects (styled-components-like) - Brutalist theme
const styles = {
    fretboard: { fill: '#e8e8e8', rx: 0 },
    string: { stroke: '#000', strokeWidth: 1.5 },
    fret: { stroke: '#000', strokeWidth: 1 },
    nut: { stroke: '#000', strokeWidth: 4 },
    inlay: { fill: '#888', r: 5 },
    marker: { fill: '#000', r: 15 },
    markerText: { fill: '#fff', fontSize: 13, fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif', fontWeight: '400' }
};

// Frets with inlay markers
const INLAY_FRETS = [3, 5, 7, 9, 12, 15];
const DOUBLE_INLAY_FRETS = [12];

// SVG namespace
const SVG_NS = 'http://www.w3.org/2000/svg';

function getFretPosition(f, totalFrets, totalLength) {
    if (f <= 0) return 0;
    const ratio = 1 - 1 / Math.pow(2, f / 12);
    const maxRatio = 1 - 1 / Math.pow(2, totalFrets / 12);
    return totalLength * ratio / maxRatio;
}

function getMidFretPosition(f, totalFrets, totalLength) {
    return (getFretPosition(f - 1, totalFrets, totalLength) + getFretPosition(f, totalFrets, totalLength)) / 2;
}

/**
 * Apply style object to SVG element
 * @param {SVGElement} element - SVG element to style
 * @param {Object} styleObj - Style object with camelCase properties
 */
function applyStyles(element, styleObj) {
    for (const [key, value] of Object.entries(styleObj)) {
        // Convert camelCase to kebab-case for SVG attributes
        const attrName = key.replace(/([A-Z])/g, '-$1').toLowerCase();
        element.setAttribute(attrName, value);
    }
}

/**
 * Create an SVG element with optional styles
 * @param {string} tag - SVG element tag name
 * @param {Object} attrs - Attributes to set
 * @param {Object} styleObj - Optional style object
 * @returns {SVGElement}
 */
function createSVGElement(tag, attrs = {}, styleObj = null) {
    const element = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) {
        element.setAttribute(key, value);
    }
    if (styleObj) {
        applyStyles(element, styleObj);
    }
    return element;
}

/**
 * Determine if we should use vertical orientation
 * @returns {boolean}
 */
function isVerticalOrientation() {
    return window.innerWidth <= 768 && window.innerHeight >= window.innerWidth;
}

/**
 * Determine string and fret from a point in SVG coordinate space
 * @param {Object} config - Fretboard configuration
 * @param {number} svgX - X coordinate in SVG viewBox space
 * @param {number} svgY - Y coordinate in SVG viewBox space
 * @returns {Object|null} - {string, fret} or null if out of bounds
 */
function getStringFretFromPoint(config, svgX, svgY) {
    const { padding, stringSpacing, isVertical, numStrings, frets, fretPositions } = config;

    let stringCoord, fretCoord;
    if (isVertical) {
        stringCoord = svgX;
        fretCoord = svgY;
    } else {
        stringCoord = svgY;
        fretCoord = svgX;
    }

    // Snap to nearest string
    const stringIndex = Math.round((stringCoord - padding) / stringSpacing);
    if (stringIndex < 0 || stringIndex >= numStrings) return null;

    // In horizontal mode, strings are drawn reversed (high E at top)
    let string;
    if (isVertical) {
        string = numStrings - stringIndex;
    } else {
        string = stringIndex + 1;
    }

    // Snap to nearest fret using precomputed positions
    let fret = 0;
    const rel = fretCoord - padding;
    for (let f = 1; f <= frets; f++) {
        if (rel >= fretPositions[f - 1]) {
            fret = f;
        } else {
            break;
        }
    }

    return { string, fret };
}

/**
 * Create the fretboard SVG
 * @param {HTMLElement} container - Container element
 * @param {Object} config - Configuration object
 * @returns {Object} - Fretboard API
 */
export function createFretboard(container, config = {}) {
    const {
        tuning = ['E', 'A', 'D', 'G', 'B', 'E'],
        frets = 15
    } = config;

    const numStrings = tuning.length;
    const isVertical = config.vertical ?? isVerticalOrientation();
    let clickCallback = null;

    // Dimensions
    const stringSpacing = config.stringSpacing ?? 35;
    const fretSpacing = config.fretSpacing ?? 70;
    const padding = 50;
    const nutWidth = 8;
    const totalLength = frets * fretSpacing;

    // Precompute fret positions
    const fretPositions = [];
    for (let f = 0; f <= frets; f++) {
        fretPositions.push(getFretPosition(f, frets, totalLength));
    }

    // Calculate SVG dimensions based on orientation
    let svgWidth, svgHeight, fretboardWidth, fretboardHeight;

    if (isVertical) {
        // Vertical: strings go left-right, frets go top-bottom
        fretboardWidth = (numStrings - 1) * stringSpacing;
        fretboardHeight = totalLength;
        svgWidth = fretboardWidth + padding * 2;
        svgHeight = fretboardHeight + padding * 2;
    } else {
        // Horizontal: strings go top-bottom, frets go left-right
        fretboardWidth = totalLength;
        fretboardHeight = (numStrings - 1) * stringSpacing;
        svgWidth = fretboardWidth + padding * 2;
        svgHeight = fretboardHeight + padding * 2;
    }

    // Create SVG element - use viewBox for scaling, CSS controls actual size
    const svg = createSVGElement('svg', {
        viewBox: `0 0 ${svgWidth} ${svgHeight}`,
        preserveAspectRatio: 'xMidYMid meet'
    });

    // Create groups for layering
    const bgGroup = createSVGElement('g', { class: 'bg-layer' });
    const inlayGroup = createSVGElement('g', { class: 'inlay-layer' });
    const fretGroup = createSVGElement('g', { class: 'fret-layer' });
    const stringGroup = createSVGElement('g', { class: 'string-layer' });
    const markerGroup = createSVGElement('g', { class: 'marker-layer' });
    const inputGroup = createSVGElement('g', { class: 'played-note-layer', 'pointer-events': 'none' });

    // Draw fretboard background
    if (isVertical) {
        const bg = createSVGElement('rect', {
            x: padding - 10,
            y: padding,
            width: fretboardWidth + 20,
            height: fretboardHeight + nutWidth
        }, styles.fretboard);
        bgGroup.appendChild(bg);
    } else {
        const bg = createSVGElement('rect', {
            x: padding,
            y: padding - 10,
            width: fretboardWidth + nutWidth,
            height: fretboardHeight + 20
        }, styles.fretboard);
        bgGroup.appendChild(bg);
    }

    let shadingRoot=null;
    function setOctaveRoot(root=0){
        if(!config.octaveShading||root===shadingRoot)return;
        shadingRoot=root;
        bgGroup.querySelector('.octave-shading')?.remove();
        drawOctaveShading(bgGroup,{midiBases:config.midiBases,frets,padding,stringSpacing,totalLength,fretPositions,isVertical,root});
    }
    setOctaveRoot(config.octaveRoot??0);

    // Draw nut
    if (isVertical) {
        const nut = createSVGElement('line', {
            x1: padding - 10,
            y1: padding,
            x2: padding + fretboardWidth + 10,
            y2: padding
        }, styles.nut);
        fretGroup.appendChild(nut);
    } else {
        const nut = createSVGElement('line', {
            x1: padding,
            y1: padding - 10,
            x2: padding,
            y2: padding + fretboardHeight + 10
        }, styles.nut);
        fretGroup.appendChild(nut);
    }

    // Draw frets
    for (let f = 1; f <= frets; f++) {
        if (isVertical) {
            const y = padding + getFretPosition(f, frets, totalLength);
            const fret = createSVGElement('line', {
                x1: padding - 10,
                y1: y,
                x2: padding + fretboardWidth + 10,
                y2: y
            }, styles.fret);
            fretGroup.appendChild(fret);
        } else {
            const x = padding + getFretPosition(f, frets, totalLength);
            const fret = createSVGElement('line', {
                x1: x,
                y1: padding - 10,
                x2: x,
                y2: padding + fretboardHeight + 10
            }, styles.fret);
            fretGroup.appendChild(fret);
        }
    }

    // Draw inlays (on fretboard)
    for (let f = 1; f <= frets; f++) {
        if (!INLAY_FRETS.includes(f)) continue;

        const isDouble = DOUBLE_INLAY_FRETS.includes(f);

        if (isVertical) {
            const y = padding + getMidFretPosition(f, frets, totalLength);
            const centerX = padding + fretboardWidth / 2;

            if (isDouble) {
                const inlay1 = createSVGElement('circle', {
                    cx: centerX - stringSpacing, cy: y
                }, styles.inlay);
                const inlay2 = createSVGElement('circle', {
                    cx: centerX + stringSpacing, cy: y
                }, styles.inlay);
                inlayGroup.appendChild(inlay1);
                inlayGroup.appendChild(inlay2);
            } else {
                const inlay = createSVGElement('circle', {
                    cx: centerX, cy: y
                }, styles.inlay);
                inlayGroup.appendChild(inlay);
            }
        } else {
            const x = padding + getMidFretPosition(f, frets, totalLength);
            const centerY = padding + fretboardHeight / 2;

            if (isDouble) {
                const inlay1 = createSVGElement('circle', {
                    cx: x, cy: centerY - stringSpacing
                }, styles.inlay);
                const inlay2 = createSVGElement('circle', {
                    cx: x, cy: centerY + stringSpacing
                }, styles.inlay);
                inlayGroup.appendChild(inlay1);
                inlayGroup.appendChild(inlay2);
            } else {
                const inlay = createSVGElement('circle', {
                    cx: x, cy: centerY
                }, styles.inlay);
                inlayGroup.appendChild(inlay);
            }
        }
    }

    // Draw side inlays (left of fretboard in vertical, below in horizontal)
    for (let f = 1; f <= frets; f++) {
        if (!INLAY_FRETS.includes(f)) continue;

        const isDouble = DOUBLE_INLAY_FRETS.includes(f);

        if (isVertical) {
            const y = padding + getMidFretPosition(f, frets, totalLength);
            const x = padding - 30;

            if (isDouble) {
                const inlay1 = createSVGElement('circle', {
                    cx: x, cy: y - 8
                }, styles.inlay);
                const inlay2 = createSVGElement('circle', {
                    cx: x, cy: y + 8
                }, styles.inlay);
                inlayGroup.appendChild(inlay1);
                inlayGroup.appendChild(inlay2);
            } else {
                const inlay = createSVGElement('circle', {
                    cx: x, cy: y
                }, styles.inlay);
                inlayGroup.appendChild(inlay);
            }
        } else {
            const x = padding + getMidFretPosition(f, frets, totalLength);
            const y = padding + fretboardHeight + 30;

            if (isDouble) {
                const inlay1 = createSVGElement('circle', {
                    cx: x - 8, cy: y
                }, styles.inlay);
                const inlay2 = createSVGElement('circle', {
                    cx: x + 8, cy: y
                }, styles.inlay);
                inlayGroup.appendChild(inlay1);
                inlayGroup.appendChild(inlay2);
            } else {
                const inlay = createSVGElement('circle', {
                    cx: x, cy: y
                }, styles.inlay);
                inlayGroup.appendChild(inlay);
            }
        }
    }

    // Draw strings
    for (let s = 0; s < numStrings; s++) {
        // String thickness varies (thicker for bass strings)
        const thickness = 0.75 + (numStrings - 1 - s) * 0.25;
        const emphasized = config.emphasizedStrings?.includes(numStrings-s);
        const stringStyle = { ...styles.string, strokeWidth: emphasized ? 3.5 : thickness };
        const stringAttrs = { 'data-string': numStrings-s, 'data-emphasized': emphasized ? 'true' : 'false' };

        if (isVertical) {
            const x = padding + s * stringSpacing;
            const string = createSVGElement('line', {
                ...stringAttrs,
                x1: x,
                y1: padding,
                x2: x,
                y2: padding + fretboardHeight
            }, stringStyle);
            stringGroup.appendChild(string);
        } else {
            // Horizontal: reverse order so high E (thin) is at top, low E (thick) at bottom
            // This matches standard tab/fretboard diagram convention
            const y = padding + (numStrings - 1 - s) * stringSpacing;
            const string = createSVGElement('line', {
                ...stringAttrs,
                x1: padding,
                y1: y,
                x2: padding + fretboardWidth,
                y2: y
            }, stringStyle);
            stringGroup.appendChild(string);
        }
    }

    // Assemble SVG
    svg.appendChild(bgGroup);
    svg.appendChild(inlayGroup);
    svg.appendChild(fretGroup);
    svg.appendChild(stringGroup);
    svg.appendChild(markerGroup);
    svg.appendChild(inputGroup);

    container.appendChild(svg);

    // Store configuration for marker calculations
    const fretboardConfig = {
        svg,
        markerGroup,
        markerScale: config.markerScale ?? 1,
        markerTextRotation: config.markerTextRotation ?? 0,
        numStrings,
        frets,
        padding,
        stringSpacing,
        fretSpacing,
        totalLength,
        fretPositions,
        isVertical,
        tuning
    };

    const positionAt = (clientX, clientY) => {
        if (Number.isFinite(config.screenRotation)) {
            const local=quarterTurnPoint(svg.getBoundingClientRect(),svgWidth,svgHeight,config.screenRotation,clientX,clientY);
            return local ? getStringFretFromPoint(fretboardConfig,local.x,local.y) : null;
        }
        const point = new DOMPoint(clientX, clientY);
        const matrix = svg.getScreenCTM();
        if (!matrix) return null;
        const local = point.matrixTransform(matrix.inverse());
        return getStringFretFromPoint(fretboardConfig, local.x, local.y);
    };
    // Click listener for Find mode
    svg.addEventListener('click', (e) => {
        if (!clickCallback) return;
        e.stopPropagation();
        const result = positionAt(e.clientX, e.clientY);
        if (result) {
            clickCallback(result.string, result.fret);
        }
    });

    // Return API
    return {
        isVertical,
        showNoteMovement:(source,destination,options)=>drawFretboardMovement(markerGroup,(string,fret)=>getMarkerPosition(fretboardConfig,string,fret),source,destination,15*fretboardConfig.markerScale,{textRotation:fretboardConfig.markerTextRotation,...options}),
        positionAt,
        showTapMarker: (string, fret) => {
            const selector = `.marker[data-string="${string}"][data-fret="${fret}"]`;
            let marker = markerGroup.querySelector(selector);
            if (marker && !marker.dataset.temporary) return;
            if (!marker) {
                marker = setMarker(fretboardConfig, string, fret, { color: '#ddd', borderColor: '#777' });
                marker.dataset.temporary = 'true';
            }
            clearTimeout(marker.tapRemovalTimer);
            marker.tapRemovalTimer = setTimeout(() => marker.remove(), 280);
        },
        showPlayedPositions: (positions, label) => {
            while (inputGroup.firstChild) inputGroup.removeChild(inputGroup.firstChild);
            for (const {string, fret} of positions) {
                if (!Number.isInteger(string) || string<1 || string>numStrings || !Number.isInteger(fret) || fret<0 || fret>frets) continue;
                const {x,y}=getMarkerPosition(fretboardConfig,string,fret);
                const group=createSVGElement('g', {class:'played-note-marker','data-string':string,'data-fret':fret,'aria-label':`Played ${label}, string ${string}, fret ${fret}`});
                group.appendChild(createSVGElement('circle',{cx:x,cy:y,r:18,class:'played-note-rainbow',fill:'none','stroke-width':5}));
                inputGroup.appendChild(group);
            }
        },
        setMarker: (string, fret, options = {}) => setMarker(fretboardConfig, string, fret, options.context
            ? {...options, ...contextMarkerColors(string, fret, {...config, frets, root:shadingRoot ?? 0})} : options),
        setOctaveRoot,
        clearMarkers: () => clearMarkers(fretboardConfig),
        highlightString: string => {
            const first = getMarkerPosition(fretboardConfig, string, 0);
            const end = padding + totalLength;
            markerGroup.appendChild(createSVGElement('rect', {
                x: first.x - 10,
                y: first.y - 10,
                width: isVertical ? 20 : end - first.x + 20,
                height: isVertical ? end - first.y + 20 : 20,
                fill: '#888', 'fill-opacity': 0.12, stroke: '#555',
                'stroke-width': 2, 'pointer-events': 'none', 'data-highlighted-string': string
            }));
        },
        highlightFretRange: (first, last, strings) => {
            const start = first === 0 ? padding - 30 : padding + getFretPosition(first - 1, frets, totalLength);
            const end = padding + getFretPosition(last, frets, totalLength);
            // Merge adjacent selected strings so the box remains one region where possible.
            const selected = [...new Set(strings ?? Array.from({length:numStrings},(_,i)=>i+1))].sort((a,b)=>a-b);
            const runs=[];
            for(const string of selected) {
                const run=runs.at(-1);
                if(run && string===run[1]+1)run[1]=string;else runs.push([string,string]);
            }
            for(const [lo,hi] of runs) {
                const a=getMarkerPosition(fretboardConfig,lo,first), b=getMarkerPosition(fretboardConfig,hi,first);
                const acrossStart=Math.min(isVertical?a.x:a.y,isVertical?b.x:b.y)-10;
                const across=(hi-lo)*stringSpacing+20;
                markerGroup.appendChild(createSVGElement('rect', {
                    x: isVertical ? acrossStart : start,
                    y: isVertical ? start : acrossStart,
                    width: isVertical ? across : end - start,
                    height: isVertical ? end - start : across,
                    fill: '#888', 'fill-opacity': 0.12, stroke: '#555',
                    'stroke-width': 2, 'pointer-events': 'none',
                    'data-fret-range': `${first}-${last}`
                }));
            }
        },
        addShape: (points, options) => addShape(fretboardConfig, points, options),
        onFretClick: (callback) => { clickCallback = callback; }
    };
}

/**
 * Calculate marker position
 * @param {Object} config - Fretboard configuration
 * @param {number} string - String number (1-6, 1 is high E)
 * @param {number} fret - Fret number (0 for open, 1+ for fretted)
 * @returns {Object} - {x, y} coordinates
 */
function getMarkerPosition(config, string, fret) {
    const { padding, stringSpacing, isVertical, numStrings, frets, totalLength } = config;

    // Convert string number (1 = high E) to index
    const stringIndex = numStrings - string;

    if (isVertical) {
        const x = padding + stringIndex * stringSpacing;
        const y = fret === 0 ? padding - 15 : padding + getMidFretPosition(fret, frets, totalLength);
        return { x, y };
    } else {
        // Horizontal: match reversed string order (high E at top, low E at bottom)
        const y = padding + (numStrings - 1 - stringIndex) * stringSpacing;
        const x = fret === 0 ? padding - 15 : padding + getMidFretPosition(fret, frets, totalLength);
        return { x, y };
    }
}

/**
 * Add or update a marker on the fretboard
 * @param {Object} config - Fretboard configuration
 * @param {number} string - String number (1-6)
 * @param {number} fret - Fret number (0 for open)
 * @param {Object} options - Marker options
 */
function setMarker(config, string, fret, options = {}) {
    const {
        color = styles.marker.fill,
        borderColor = null,
        borderWidth = 2,
        text = '',
        textColor = styles.markerText.fill,
        rainbowBorder = false
    } = options;

    const { markerGroup } = config;
    const { x, y } = getMarkerPosition(config, string, fret);

    // Create marker group
    const group = createSVGElement('g', { class: 'marker', 'data-string': string, 'data-fret': fret, 'data-pitch-class': getNoteAt(config.numStrings-string, fret, config.tuning) });

    // Create circle with border
    const circleStyle = { ...styles.marker, r: styles.marker.r * config.markerScale, fill: color };
    if (borderColor && !rainbowBorder) {
        circleStyle.stroke = borderColor;
        circleStyle.strokeWidth = borderWidth;
    } else if (rainbowBorder) {
        circleStyle.strokeWidth = borderWidth;
    }
    const circle = createSVGElement('circle', {
        cx: x,
        cy: y
    }, circleStyle);
    if (rainbowBorder) {
        circle.classList.add('rainbow-border');
    }
    group.appendChild(circle);

    // Create text label if provided
    if (text) {
        const label = createSVGElement('text', {
            x: x,
            y: y,
            'text-anchor': 'middle',
            'dominant-baseline': 'central'
        }, { ...styles.markerText, fontSize: styles.markerText.fontSize * config.markerScale, fill: textColor });
        // SVG coordinates avoid Safari text bounding-box transform inconsistencies.
        if (config.markerTextRotation) {
            label.setAttribute('transform', `rotate(${config.markerTextRotation} ${x} ${y})`);
        }
        label.textContent = text;
        group.appendChild(label);
    }

    markerGroup.appendChild(group);
    return group;
}

/**
 * Clear all markers from the fretboard
 * @param {Object} config - Fretboard configuration
 */
function clearMarkers(config) {
    const { markerGroup } = config;
    while (markerGroup.firstChild) {
        markerGroup.removeChild(markerGroup.firstChild);
    }
}

/**
 * Add a shape overlay connecting multiple points
 * @param {Object} config - Fretboard configuration
 * @param {Array} points - Array of {string, fret} objects
 * @param {Object} options - Shape options
 */
function addShape(config, points, options = {}) {
    const {
        stroke = '#000',
        strokeWidth = 1,
        fill = 'none',
        opacity = 0.3
    } = options;

    if (points.length < 2) return;

    const { markerGroup } = config;

    // Calculate path coordinates
    const pathPoints = points.map(p => getMarkerPosition(config, p.string, p.fret));

    // Create path
    const pathData = pathPoints
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
        .join(' ') + ' Z';

    const path = createSVGElement('path', {
        d: pathData,
        stroke,
        'stroke-width': strokeWidth,
        fill,
        opacity
    });

    markerGroup.appendChild(path);
}
