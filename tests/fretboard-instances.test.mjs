import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFretboard } from '../static/js/core/fretboard.js';

class Node {
    constructor(tag) { this.tag = tag; this.children = []; this.attrs = {}; this.listeners = {}; this.classList = { add() {} }; }
    setAttribute(key, value) { this.attrs[key] = value; }
    appendChild(node) { this.children.push(node); }
    removeChild(node) { this.children.splice(this.children.indexOf(node), 1); }
    get firstChild() { return this.children[0]; }
    addEventListener(name, fn) { this.listeners[name] = fn; }
    getScreenCTM() { return { inverse() {} }; }
}

test('multiple fretboards isolate markers and click handlers', () => {
    const previousDocument = globalThis.document;
    const previousPoint = globalThis.DOMPoint;
    globalThis.document = { createElementNS: (_, tag) => new Node(tag) };
    globalThis.DOMPoint = class { matrixTransform() { return { x: 80, y: 50 }; } };
    try {
        const first = new Node('div'), second = new Node('div');
        const a = createFretboard(first, { vertical: false });
        const b = createFretboard(second, { vertical: true, markerScale: 1.35, stringSpacing: 48 });
        a.setMarker(1, 1, { text: '1' }); b.setMarker(2, 2, { text: '3' });
        const layer = host => host.children[0].children.find(node => node.attrs.class === 'marker-layer');
        a.clearMarkers();
        assert.equal(layer(first).children.length, 0);
        assert.equal(layer(second).children.length, 1);
        let callsA = 0, callsB = 0;
        a.onFretClick(() => callsA++); b.onFretClick(() => callsB++);
        const event = { clientX: 80, clientY: 50, stopPropagation() {} };
        first.children[0].listeners.click(event);
        assert.equal(callsA, 1); assert.equal(callsB, 0);
        second.children[0].listeners.click(event);
        assert.equal(callsA, 1); assert.equal(callsB, 1);
    } finally {
        globalThis.document = previousDocument; globalThis.DOMPoint = previousPoint;
    }
});

test('landscape labels rotate around their marker centers without moving circles', () => {
    const previousDocument = globalThis.document;
    globalThis.document = { createElementNS: (_, tag) => new Node(tag) };
    try {
        for (const rotation of [0, 90, -90]) {
            const host = new Node('div');
            const board = createFretboard(host, { vertical: true, markerTextRotation: rotation });
            for (const fret of [0, 4, 15]) board.setMarker(1, fret, { text: 'Gb' });
            const layer = host.children[0].children.find(node => node.attrs.class === 'marker-layer');
            for (const marker of layer.children) {
                const [circle, text] = marker.children;
                assert.equal(text.textContent, 'Gb');
                assert.equal(text.attrs.x, circle.attrs.cx);
                assert.equal(text.attrs.y, circle.attrs.cy);
                assert.equal(circle.attrs.transform, undefined);
                assert.equal(text.attrs.transform, rotation ? `rotate(${rotation} ${circle.attrs.cx} ${circle.attrs.cy})` : undefined);
            }
        }
    } finally { globalThis.document = previousDocument; }
});

test('played note overlay preserves scale markers and stays independent of other boards',()=>{
    const previousDocument=globalThis.document;
    globalThis.document={createElementNS:(_,tag)=>new Node(tag)};
    try {
        const first=new Node('div'),second=new Node('div');
        const a=createFretboard(first,{vertical:false}),b=createFretboard(second,{vertical:true});
        a.setMarker(1,5,{text:'scale'});
        a.showPlayedPositions([{string:1,fret:0},{string:2,fret:5}],'E4');
        const layers=first.children[0].children;
        const overlay=layers.find(n=>n.attrs.class==='played-note-layer');
        assert.equal(overlay.children.length,2);
        assert.equal(overlay.attrs['pointer-events'],'none');
        a.clearMarkers();assert.equal(overlay.children.length,2);
        a.setMarker(1,5,{text:'new scale'});a.showPlayedPositions([],'');
        assert.equal(layers.find(n=>n.attrs.class==='marker-layer').children.length,1);
        assert.equal(second.children[0].children.find(n=>n.attrs.class==='played-note-layer').children.length,0);
        b.showPlayedPositions([{string:1,fret:0},{string:7,fret:4}],'E4');
        assert.equal(second.children[0].children.find(n=>n.attrs.class==='played-note-layer').children.length,1);
    } finally {globalThis.document=previousDocument;}
});

test('automatic fretboard orientation follows portrait and narrow landscape viewports', () => {
    const previousDocument = globalThis.document;
    const previousWindow = globalThis.window;
    globalThis.document = { createElementNS: (_, tag) => new Node(tag) };
    try {
        for (const [width, height, vertical] of [[393, 750, true], [700, 330, false], [852, 300, false], [1024, 768, false]]) {
            globalThis.window = { innerWidth: width, innerHeight: height };
            const board = createFretboard(new Node('div'));
            assert.equal(board.isVertical, vertical, `${width} × ${height}`);
        }
    } finally {
        globalThis.document = previousDocument;
        globalThis.window = previousWindow;
    }
});
