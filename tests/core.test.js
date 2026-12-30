import test from 'node:test';
import assert from 'node:assert/strict';

import {
    createMatrix,
    createPiece,
    collide,
    rotateMatrix,
    merge,
    getFullRows,
    clearRows,
    ghostPosition,
    Bag,
    PIECE_TYPES,
} from '../src/core.js';

test('createMatrix creates a zero-filled grid of the right size', () => {
    const m = createMatrix(12, 20);
    assert.equal(m.length, 20);
    assert.ok(m.every(row => row.length === 12 && row.every(v => v === 0)));
});

test('createPiece returns a square matrix for every type', () => {
    for (const type of PIECE_TYPES) {
        const m = createPiece(type);
        assert.ok(m.length > 0);
        assert.ok(m.every(row => row.length === m.length));
        assert.ok(m.some(row => row.some(v => v !== 0)));
    }
    assert.throws(() => createPiece('X'));
});

test('collide detects walls, floor and stacked blocks', () => {
    const arena = createMatrix(12, 20);
    const o = createPiece('O');
    assert.equal(collide(arena, o, { x: 0, y: 0 }), false);
    assert.equal(collide(arena, o, { x: -1, y: 0 }), true);   // left wall
    assert.equal(collide(arena, o, { x: 11, y: 0 }), true);   // right wall
    assert.equal(collide(arena, o, { x: 5, y: 19 }), true);   // floor
    assert.equal(collide(arena, o, { x: 5, y: 18 }), false);  // resting on floor
    arena[10][5] = 1;
    assert.equal(collide(arena, o, { x: 5, y: 9 }), true);    // stacked block
});

test('rotateMatrix rotates clockwise and counter-clockwise without mutating', () => {
    const t = createPiece('T');
    const original = t.map(row => row.slice());
    const cw = rotateMatrix(t, 1);
    assert.deepEqual(t, original, 'original must not be mutated');
    assert.deepEqual(cw, [
        [0, 7, 0],
        [0, 7, 7],
        [0, 7, 0],
    ]);
    assert.deepEqual(rotateMatrix(cw, -1), original, 'inverse rotation restores shape');
});

test('rotateMatrix handles the I piece', () => {
    const i = createPiece('I');
    const rotated = rotateMatrix(i, 1);
    // Vertical I occupies column 2 of the 4x4 grid.
    for (let y = 0; y < 4; y++) {
        assert.equal(rotated[y][2], 1);
        assert.equal(rotated[y].filter(v => v !== 0).length, 1);
    }
});

test('merge writes piece values into the arena', () => {
    const arena = createMatrix(12, 20);
    merge(arena, createPiece('O'), { x: 4, y: 18 });
    assert.equal(arena[18][4], 4);
    assert.equal(arena[18][5], 4);
    assert.equal(arena[19][4], 4);
    assert.equal(arena[19][5], 4);
    assert.equal(arena[17][4], 0);
});

test('getFullRows finds complete rows, including the top row', () => {
    const arena = createMatrix(12, 20);
    arena[0].fill(2);
    arena[19].fill(3);
    arena[10][0] = 1; // incomplete
    assert.deepEqual(getFullRows(arena), [0, 19]);
});

test('clearRows removes rows and shifts the stack down', () => {
    const arena = createMatrix(12, 20);
    arena[18].fill(1);
    arena[19].fill(2);
    arena[17][3] = 5; // a block above the cleared rows
    const cleared = clearRows(arena, [18, 19]);
    assert.equal(cleared, 2);
    // The block at row 17 falls two rows down to row 19.
    assert.equal(arena[19][3], 5);
    assert.equal(arena[19].filter(v => v !== 0).length, 1);
    assert.ok(arena[18].every(v => v === 0));
});

test('Bag deals each of the 7 pieces exactly once per bag', () => {
    const bag = new Bag();
    for (let round = 0; round < 10; round++) {
        const dealt = [];
        for (let i = 0; i < 7; i++) dealt.push(bag.next());
        assert.deepEqual([...dealt].sort(), PIECE_TYPES.split('').sort());
    }
});

test('Bag is deterministic with a seeded random source', () => {
    const seed = () => {
        let s = 42;
        return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
    };
    const a = new Bag(seed());
    const b = new Bag(seed());
    for (let i = 0; i < 21; i++) assert.equal(a.next(), b.next());
});

test('ghostPosition lands on the floor and on top of the stack', () => {
    const arena = createMatrix(12, 20);
    const o = createPiece('O');
    assert.equal(ghostPosition(arena, o, { x: 5, y: 0 }), 18);
    arena[12][5] = 1;
    assert.equal(ghostPosition(arena, o, { x: 5, y: 0 }), 10);
});

test('merge ignores cells above the top of the arena', () => {
    const arena = createMatrix(4, 4);
    const piece = [
        [0, 1, 0],
        [0, 1, 0],
        [0, 1, 0],
    ];
    assert.doesNotThrow(() => merge(arena, piece, { x: 0, y: -1 }));
    assert.equal(arena[0][1], 1);
    assert.equal(arena[1][1], 1);
    assert.equal(arena[2][1], 0);
});
