// Game state machine. Pure logic (no DOM), driven by tick(dt) from the
// render loop. States: 'playing' | 'clearing' | 'paused' | 'over'.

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
    LINE_SCORES,
} from './core.js';

export const WIDTH = 12;
export const HEIGHT = 20;
export const QUEUE_LENGTH = 5;

export class Game {
    static CLEAR_MS = 220;

    constructor({ random = Math.random } = {}) {
        this.random = random;
        this.reset();
    }

    reset() {
        this.arena = createMatrix(WIDTH, HEIGHT);
        this.bag = new Bag(this.random);
        this.queue = [];
        this.hold = null;
        this.canHold = true;
        this.score = 0;
        this.lines = 0;
        this.level = 1;
        this.state = 'playing';
        this.dropCounter = 0;
        this.clearing = null;
        this.pausedFrom = null;
        // Number of pieces spawned; lets input code tell when the active
        // piece has been replaced (e.g. mid-gesture).
        this.pieceCount = 0;
        this.fillQueue();
        this.spawn();
    }

    // True while the game is advancing (not paused, not over).
    get running() {
        return this.state === 'playing' || this.state === 'clearing';
    }

    get dropInterval() {
        return Math.max(90, 1000 - (this.level - 1) * 85);
    }

    get ghostY() {
        return ghostPosition(this.arena, this.player.matrix, this.player.pos);
    }

    fillQueue() {
        while (this.queue.length < QUEUE_LENGTH) {
            this.queue.push(this.bag.next());
        }
    }

    spawn(type) {
        const t = type ?? this.queue.shift();
        this.fillQueue();
        this.player = {
            type: t,
            matrix: createPiece(t),
            pos: {
                x: (WIDTH / 2 | 0) - (createPiece(t)[0].length / 2 | 0),
                y: 0,
            },
        };
        this.canHold = true;
        this.dropCounter = 0;
        this.pieceCount++;
        if (collide(this.arena, this.player.matrix, this.player.pos)) {
            this.state = 'over';
        }
    }

    move(offset) {
        if (this.state !== 'playing') return false;
        this.player.pos.x += offset;
        if (collide(this.arena, this.player.matrix, this.player.pos)) {
            this.player.pos.x -= offset;
            return false;
        }
        return true;
    }

    rotate(dir) {
        if (this.state !== 'playing') return;
        const rotated = rotateMatrix(this.player.matrix, dir);
        const { x, y } = this.player.pos;
        // Simple wall kicks: try horizontal shifts, then one row up.
        const kicks = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1]];
        for (const [dx, dy] of kicks) {
            if (!collide(this.arena, rotated, { x: x + dx, y: y + dy })) {
                this.player.matrix = rotated;
                this.player.pos.x = x + dx;
                this.player.pos.y = y + dy;
                return;
            }
        }
    }

    // Moves the piece down one row. Never locks: a grounded piece is left
    // for gravity to lock, so a held key or drag cannot spill onto the next
    // piece. Returns whether the piece moved.
    softDrop() {
        if (this.state !== 'playing') return false;
        this.player.pos.y++;
        if (collide(this.arena, this.player.matrix, this.player.pos)) {
            this.player.pos.y--;
            return false;
        }
        this.score += 1;
        this.dropCounter = 0;
        return true;
    }

    hardDrop() {
        if (this.state !== 'playing') return;
        const y = this.ghostY;
        this.score += (y - this.player.pos.y) * 2;
        this.player.pos.y = y;
        this.lock();
        this.dropCounter = 0;
    }

    holdPiece() {
        if (this.state !== 'playing' || !this.canHold) return;
        const current = this.player.type;
        if (this.hold === null) {
            this.hold = current;
            this.spawn();
        } else {
            const swapped = this.hold;
            this.hold = current;
            this.spawn(swapped);
        }
        this.canHold = false;
    }

    lock() {
        const { matrix, pos } = this.player;
        merge(this.arena, matrix, pos);
        // Lock out: part of the piece is above the top of the board.
        if (matrix.some((row, y) => y + pos.y < 0 && row.some(v => v !== 0))) {
            this.state = 'over';
            return;
        }
        const rows = getFullRows(this.arena);
        if (rows.length > 0) {
            this.state = 'clearing';
            this.clearing = { rows, timer: 0 };
        } else {
            this.spawn();
        }
    }

    finishClear() {
        const n = this.clearing.rows.length;
        clearRows(this.arena, this.clearing.rows);
        this.score += LINE_SCORES[n] * this.level;
        this.lines += n;
        this.level = Math.floor(this.lines / 10) + 1;
        this.clearing = null;
        this.state = 'playing';
        this.spawn();
    }

    togglePause() {
        if (this.running) {
            this.pausedFrom = this.state;
            this.state = 'paused';
        } else if (this.state === 'paused') {
            this.state = this.pausedFrom ?? 'playing';
            this.pausedFrom = null;
        }
    }

    tick(deltaTime) {
        if (this.state === 'playing') {
            this.dropCounter += deltaTime;
            if (this.dropCounter > this.dropInterval) {
                this.player.pos.y++;
                if (collide(this.arena, this.player.matrix, this.player.pos)) {
                    this.player.pos.y--;
                    this.lock();
                }
                this.dropCounter = 0;
            }
        } else if (this.state === 'clearing') {
            this.clearing.timer += deltaTime;
            if (this.clearing.timer >= Game.CLEAR_MS) {
                this.finishClear();
            }
        }
    }
}
