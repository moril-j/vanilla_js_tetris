import test from 'node:test';
import assert from 'node:assert/strict';

import { AutoRepeat } from '../src/input.js';

// A 10-wide track with the piece starting at x = 5.
function setup(options = {}) {
    const state = { x: 5, drops: 0 };
    const repeat = new AutoRepeat({
        das: 100,
        arr: 20,
        softDropInterval: 40,
        move: dir => {
            const next = state.x + dir;
            if (next < 0 || next > 9) return false;
            state.x = next;
            return true;
        },
        softDrop: () => { state.drops++; },
        ...options,
    });
    return { state, repeat };
}

test('a press moves once immediately, then waits for DAS', () => {
    const { state, repeat } = setup();
    repeat.press('left');
    assert.equal(state.x, 4);
    repeat.update(99);
    assert.equal(state.x, 4, 'no repeat before DAS elapses');
    repeat.update(1);
    assert.equal(state.x, 3, 'first repeat exactly at DAS');
});

test('after DAS, moves repeat every ARR and carry over leftover time', () => {
    const { state, repeat } = setup();
    repeat.press('right');
    repeat.update(100); // DAS -> 7
    assert.equal(state.x, 7);
    repeat.update(50); // two ARR steps, 10 ms left over
    assert.equal(state.x, 9);
    const { state: s2, repeat: r2 } = setup();
    r2.press('left');
    r2.update(100);
    r2.update(30);
    r2.update(10); // 30 + 10 = two 20 ms steps
    assert.equal(s2.x, 1);
});

test('ARR 0 slides to the wall as soon as DAS elapses', () => {
    const { state, repeat } = setup({ arr: 0 });
    repeat.press('left');
    repeat.update(99);
    assert.equal(state.x, 4);
    repeat.update(1);
    assert.equal(state.x, 0);
});

test('releasing stops the repeat', () => {
    const { state, repeat } = setup();
    repeat.press('left');
    repeat.update(100);
    repeat.release('left');
    repeat.update(500);
    assert.equal(state.x, 3);
});

test('the most recent direction wins; releasing it falls back after a fresh DAS', () => {
    const { state, repeat } = setup();
    repeat.press('left'); // 4
    repeat.update(100); // 3, charged
    repeat.press('right'); // 4
    assert.equal(state.x, 4);
    repeat.update(99);
    assert.equal(state.x, 4, 'new direction has its own delay');
    repeat.update(1);
    assert.equal(state.x, 5);
    repeat.release('right');
    repeat.update(99);
    assert.equal(state.x, 5, 'fallback direction waits for DAS again');
    repeat.update(1);
    assert.equal(state.x, 4);
});

test('pressing an already-held key again (OS key repeat) does nothing', () => {
    const { state, repeat } = setup();
    repeat.press('left');
    repeat.update(60);
    repeat.press('left');
    assert.equal(state.x, 4);
    repeat.update(40);
    assert.equal(state.x, 3, 'DAS was not restarted');
});

test('soft drop fires at once and then at its own interval, independent of shifting', () => {
    const { state, repeat } = setup();
    repeat.press('down');
    assert.equal(state.drops, 1);
    repeat.press('left');
    repeat.update(100);
    assert.equal(state.drops, 3);
    assert.equal(state.x, 3);
    repeat.release('down');
    repeat.update(200);
    assert.equal(state.drops, 3);
});

test('releaseAll clears every held input', () => {
    const { state, repeat } = setup();
    repeat.press('left');
    repeat.press('down');
    repeat.releaseAll();
    repeat.update(1000);
    assert.equal(state.x, 4);
    assert.equal(state.drops, 1);
});
