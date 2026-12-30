// Pure game logic — no DOM access, so it can be unit-tested in Node.

export const PIECE_TYPES = 'IJLOSTZ';

export const LINE_SCORES = [0, 100, 300, 500, 800];

export function createMatrix(w, h) {
    const matrix = [];
    while (h--) {
        matrix.push(new Array(w).fill(0));
    }
    return matrix;
}

export function createPiece(type) {
    if (type === 'I') {
        return [
            [0, 0, 0, 0],
            [1, 1, 1, 1],
            [0, 0, 0, 0],
            [0, 0, 0, 0],
        ];
    } else if (type === 'L') {
        return [
            [0, 2, 0],
            [0, 2, 0],
            [0, 2, 2],
        ];
    } else if (type === 'J') {
        return [
            [0, 3, 0],
            [0, 3, 0],
            [3, 3, 0],
        ];
    } else if (type === 'O') {
        return [
            [4, 4],
            [4, 4],
        ];
    } else if (type === 'Z') {
        return [
            [5, 5, 0],
            [0, 5, 5],
            [0, 0, 0],
        ];
    } else if (type === 'S') {
        return [
            [0, 6, 6],
            [6, 6, 0],
            [0, 0, 0],
        ];
    } else if (type === 'T') {
        return [
            [0, 7, 0],
            [7, 7, 7],
            [0, 0, 0],
        ];
    }
    throw new Error(`Unknown piece type: ${type}`);
}

export function collide(arena, matrix, pos) {
    for (let y = 0; y < matrix.length; ++y) {
        for (let x = 0; x < matrix[y].length; ++x) {
            if (matrix[y][x] === 0) continue;
            const ay = y + pos.y;
            const ax = x + pos.x;
            if (ax < 0 || ax >= arena[0].length || ay >= arena.length) return true;
            if (ay >= 0 && arena[ay][ax] !== 0) return true;
        }
    }
    return false;
}

// Returns a rotated copy; the original matrix is not modified.
export function rotateMatrix(matrix, dir) {
    const result = matrix.map(row => row.slice());
    for (let y = 0; y < result.length; ++y) {
        for (let x = 0; x < y; ++x) {
            [result[x][y], result[y][x]] = [result[y][x], result[x][y]];
        }
    }
    if (dir > 0) {
        result.forEach(row => row.reverse());
    } else {
        result.reverse();
    }
    return result;
}

// Cells above the top of the arena (negative rows) are skipped.
export function merge(arena, matrix, pos) {
    matrix.forEach((row, y) => {
        if (y + pos.y < 0) return;
        row.forEach((value, x) => {
            if (value !== 0) {
                arena[y + pos.y][x + pos.x] = value;
            }
        });
    });
}

export function getFullRows(arena) {
    const rows = [];
    for (let y = 0; y < arena.length; ++y) {
        if (arena[y].every(value => value !== 0)) rows.push(y);
    }
    return rows;
}

export function clearRows(arena, rows) {
    const sorted = [...rows].sort((a, b) => a - b);
    for (const y of sorted) {
        arena.splice(y, 1);
        arena.unshift(new Array(arena[0].length).fill(0));
    }
    return sorted.length;
}

// Lowest y the piece can fall to from its current position.
export function ghostPosition(arena, matrix, pos) {
    let y = pos.y;
    while (!collide(arena, matrix, { x: pos.x, y: y + 1 })) {
        y++;
    }
    return y;
}

// 7-bag randomizer: every group of 7 pieces contains each type exactly once.
export class Bag {
    constructor(random = Math.random) {
        this.random = random;
        this.items = [];
    }

    next() {
        if (this.items.length === 0) {
            this.items = PIECE_TYPES.split('');
            for (let i = this.items.length - 1; i > 0; --i) {
                const j = this.random() * (i + 1) | 0;
                [this.items[i], this.items[j]] = [this.items[j], this.items[i]];
            }
        }
        return this.items.pop();
    }
}
