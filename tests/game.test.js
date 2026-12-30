import test from 'node:test';
import assert from 'node:assert/strict';

import { Game, WIDTH, HEIGHT, QUEUE_LENGTH } from '../src/game.js';
import { createPiece, collide, rotateMatrix } from '../src/core.js';

function seededRandom(seed = 42) {
    let s = seed;
    return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
}

function newGame() {
    return new Game({ random: seededRandom() });
}

test('a new game starts playing with a full queue and a spawned piece', () => {
    const game = newGame();
    assert.equal(game.state, 'playing');
    assert.equal(game.queue.length, QUEUE_LENGTH);
    assert.ok(game.player.matrix);
    assert.equal(game.score, 0);
    assert.equal(game.level, 1);
    assert.equal(game.arena.length, HEIGHT);
    assert.equal(game.arena[0].length, WIDTH);
});

test('the queue stays full after pieces spawn', () => {
    const game = newGame();
    for (let i = 0; i < 30; i++) {
        game.hardDrop();
        if (game.state === 'over') break;
        if (game.state === 'clearing') game.tick(Game.CLEAR_MS);
        assert.ok(game.queue.length >= QUEUE_LENGTH);
    }
});

test('move respects the walls', () => {
    const game = newGame();
    for (let i = 0; i < 30; i++) game.move(-1);
    const leftmost = Math.min(...game.player.matrix.flatMap((row, y) =>
        row.map((v, x) => (v !== 0 ? x : Infinity))));
    assert.ok(game.player.pos.x + leftmost >= 0);
    for (let i = 0; i < 60; i++) game.move(1);
    const rightmost = Math.max(...game.player.matrix.flatMap((row, y) =>
        row.map((v, x) => (v !== 0 ? x : -Infinity))));
    assert.ok(game.player.pos.x + rightmost < WIDTH);
});

test('soft drop moves the piece down and scores 1 per cell', () => {
    const game = newGame();
    const y = game.player.pos.y;
    game.softDrop();
    assert.equal(game.player.pos.y, y + 1);
    assert.equal(game.score, 1);
});

test('hard drop locks the piece immediately and scores 2 per cell', () => {
    const game = newGame();
    const distance = game.ghostY - game.player.pos.y;
    const nextType = game.queue[0];
    game.hardDrop();
    assert.equal(game.score, distance * 2);
    assert.ok(game.arena.some(row => row.some(v => v !== 0)), 'piece merged into arena');
    assert.equal(game.player.type, nextType, 'the next piece from the queue spawned');
    assert.equal(game.player.pos.y, 0);
});

test('hold swaps pieces and can only be used once per turn', () => {
    const game = newGame();
    const first = game.player.type;
    const next = game.queue[0];
    game.holdPiece();
    assert.equal(game.hold, first);
    assert.equal(game.player.type, next);
    assert.equal(game.canHold, false);
    game.holdPiece(); // ignored until the piece locks
    assert.equal(game.player.type, next);
    game.hardDrop();
    if (game.state === 'clearing') game.tick(Game.CLEAR_MS);
    assert.equal(game.canHold, true);
    const afterLock = game.player.type;
    game.holdPiece();
    assert.equal(game.player.type, first, 'held piece comes back');
    assert.equal(game.hold, afterLock);
});

test('a completed line enters clearing, then scores and respawns', () => {
    const game = newGame();
    // Fill the bottom row except a 4-wide gap at columns 4-7.
    for (let x = 0; x < WIDTH; x++) {
        if (x < 4 || x > 7) game.arena[HEIGHT - 1][x] = 1;
    }
    game.player = { type: 'I', matrix: createPiece('I'), pos: { x: 4, y: 0 } };
    game.hardDrop();
    assert.equal(game.state, 'clearing');
    assert.deepEqual(game.clearing.rows, [HEIGHT - 1]);
    game.tick(Game.CLEAR_MS);
    assert.equal(game.state, 'playing');
    assert.equal(game.lines, 1);
    // 100 for the line + 2 per dropped cell.
    assert.ok(game.score >= 100);
    assert.ok(game.arena[HEIGHT - 1].every(v => v === 0));
});

test('a tetris (4 lines) scores 800 at level 1', () => {
    const game = newGame();
    for (let y = HEIGHT - 4; y < HEIGHT; y++) {
        for (let x = 0; x < WIDTH; x++) {
            if (x !== 5) game.arena[y][x] = 1;
        }
    }
    // Vertical I occupies column 2 of its matrix; x = 3 puts it at column 5.
    const vertical = createPiece('I').map((row, y) => row.map((_, x) => (x === 2 ? 1 : 0)));
    game.player = { type: 'I', matrix: vertical, pos: { x: 3, y: 0 } };
    game.hardDrop();
    assert.equal(game.state, 'clearing');
    assert.equal(game.clearing.rows.length, 4);
    game.tick(Game.CLEAR_MS);
    assert.equal(game.lines, 4);
    assert.ok(game.score >= 800);
});

test('level increases every 10 lines and speeds up the drop interval', () => {
    const game = newGame();
    const slow = game.dropInterval;
    game.lines = 9;
    for (let x = 0; x < WIDTH; x++) {
        if (x < 4 || x > 7) game.arena[HEIGHT - 1][x] = 1;
    }
    game.player = { type: 'I', matrix: createPiece('I'), pos: { x: 4, y: 0 } };
    game.hardDrop();
    game.tick(Game.CLEAR_MS);
    assert.equal(game.lines, 10);
    assert.equal(game.level, 2);
    assert.ok(game.dropInterval < slow);
});

test('gravity drops the piece after one interval', () => {
    const game = newGame();
    const y = game.player.pos.y;
    game.tick(game.dropInterval + 1);
    assert.equal(game.player.pos.y, y + 1);
});

test('pause freezes the game and blocks input', () => {
    const game = newGame();
    game.togglePause();
    assert.equal(game.state, 'paused');
    const y = game.player.pos.y;
    const score = game.score;
    game.tick(5000);
    game.move(-1);
    game.softDrop();
    game.hardDrop();
    game.holdPiece();
    assert.equal(game.player.pos.y, y);
    assert.equal(game.score, score);
    game.togglePause();
    assert.equal(game.state, 'playing');
});

test('spawning into a filled board ends the game; reset starts over', () => {
    const game = newGame();
    for (let y = 0; y < 2; y++) {
        for (let x = 1; x < WIDTH; x++) game.arena[y][x] = 1;
    }
    game.spawn();
    assert.equal(game.state, 'over');
    game.reset();
    assert.equal(game.state, 'playing');
    assert.equal(game.score, 0);
    assert.ok(game.arena.every(row => row.every(v => v === 0)));
});

test('rotate applies wall kicks near the left wall', () => {
    const game = newGame();
    const vertical = rotateMatrix(createPiece('I'), 1); // column 2 filled
    game.player = { type: 'I', matrix: vertical, pos: { x: -2, y: 5 } };
    assert.equal(collide(game.arena, game.player.matrix, game.player.pos), false);
    game.rotate(1); // horizontal I would hang off the wall without a +2 kick
    assert.equal(collide(game.arena, game.player.matrix, game.player.pos), false);
    assert.equal(game.player.pos.x, 0);
});

test('a piece kicked above the top of the board ends the game instead of crashing', () => {
    const game = newGame();
    // Stack reaches row 2, leaving only rows 0-1 free (column 0 open so no row is full).
    for (let y = 2; y < HEIGHT; y++) {
        for (let x = 1; x < WIDTH; x++) game.arena[y][x] = 1;
    }
    game.spawn('T');
    assert.equal(game.state, 'playing');
    game.rotate(1); // only fits by kicking one row up
    assert.equal(game.player.pos.y, -1);
    assert.doesNotThrow(() => game.hardDrop());
    assert.equal(game.state, 'over');
});

test('soft drop on the ground does not lock; gravity locks after one interval', () => {
    const game = newGame();
    const type = game.player.type;
    game.player.pos.y = game.ghostY;
    const score = game.score;
    for (let i = 0; i < 5; i++) game.softDrop();
    assert.equal(game.player.type, type, 'same piece is still active');
    assert.equal(game.score, score, 'no points for a blocked soft drop');
    assert.equal(game.pieceCount, 1);
    game.tick(game.dropInterval + 1);
    assert.equal(game.pieceCount, 2, 'gravity locked the piece and spawned the next');
});

test('pausing during the line-clear animation resumes the animation', () => {
    const game = newGame();
    for (let x = 0; x < WIDTH; x++) {
        if (x < 4 || x > 7) game.arena[HEIGHT - 1][x] = 1;
    }
    game.player = { type: 'I', matrix: createPiece('I'), pos: { x: 4, y: 0 } };
    game.hardDrop();
    assert.equal(game.state, 'clearing');
    game.togglePause();
    assert.equal(game.state, 'paused');
    game.tick(Game.CLEAR_MS * 2);
    assert.equal(game.lines, 0, 'nothing advances while paused');
    game.togglePause();
    assert.equal(game.state, 'clearing');
    game.tick(Game.CLEAR_MS);
    assert.equal(game.state, 'playing');
    assert.equal(game.lines, 1);
});
