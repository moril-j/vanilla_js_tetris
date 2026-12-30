// Auto-repeat for held movement inputs (keyboard and touch buttons).
// Pure logic, driven by update(dt) from the render loop, so it does not
// depend on the operating system's key-repeat settings.
//
// DAS (delayed auto shift): how long a direction is held before it repeats.
// ARR (auto repeat rate):   time between repeats; 0 slides to the wall at once.

export const DAS_RANGE = { min: 50, max: 300, default: 170 };
export const ARR_RANGE = { min: 0, max: 100, default: 50 };
export const SOFT_DROP_MS = 40;

const DIRECTIONS = { left: -1, right: 1 };

// Upper bound on moves per update, so ARR 0 or a long frame cannot loop forever.
const MAX_STEPS = 100;

export class AutoRepeat {
    // move(dir) shifts the piece by -1/1 and returns whether it moved;
    // softDrop() moves it down one row.
    constructor({ move, softDrop, das = DAS_RANGE.default, arr = ARR_RANGE.default, softDropInterval = SOFT_DROP_MS }) {
        this.move = move;
        this.softDrop = softDrop;
        this.das = das;
        this.arr = arr;
        this.softDropInterval = softDropInterval;
        this.releaseAll();
    }

    // Direction currently repeating: the most recently pressed one still held.
    get direction() {
        return this.held.length ? this.held[this.held.length - 1] : 0;
    }

    // action: 'left' | 'right' | 'down'. Acts once immediately, then repeats
    // while held. Pressing an already-held action does nothing.
    press(action) {
        if (action === 'down') {
            if (this.down) return;
            this.down = true;
            this.downTimer = 0;
            this.softDrop();
            return;
        }
        const dir = DIRECTIONS[action];
        if (!dir || this.held.includes(dir)) return;
        this.held.push(dir);
        this.restartShift();
        this.move(dir);
    }

    release(action) {
        if (action === 'down') {
            this.down = false;
            return;
        }
        const dir = DIRECTIONS[action];
        const index = this.held.indexOf(dir);
        if (index === -1) return;
        const wasActive = index === this.held.length - 1;
        this.held.splice(index, 1);
        // Falling back to the other held direction starts its delay afresh.
        if (wasActive) this.restartShift();
    }

    releaseAll() {
        this.held = [];
        this.down = false;
        this.downTimer = 0;
        this.restartShift();
    }

    restartShift() {
        this.shiftTimer = 0;
        this.charged = false;
    }

    update(deltaTime) {
        const dir = this.direction;
        if (dir !== 0) {
            this.shiftTimer += deltaTime;
            let steps = 0;
            if (!this.charged && this.shiftTimer >= this.das) {
                this.charged = true;
                this.shiftTimer -= this.das;
                steps = 1;
            }
            if (this.charged) {
                if (this.arr <= 0) {
                    steps = MAX_STEPS;
                    this.shiftTimer = 0;
                } else {
                    steps += Math.floor(this.shiftTimer / this.arr);
                    this.shiftTimer %= this.arr;
                }
            }
            steps = Math.min(steps, MAX_STEPS);
            while (steps-- > 0 && this.move(dir)) { /* keep sliding */ }
        }

        if (this.down) {
            this.downTimer += deltaTime;
            let steps = Math.min(Math.floor(this.downTimer / this.softDropInterval), MAX_STEPS);
            this.downTimer %= this.softDropInterval;
            while (steps-- > 0) this.softDrop();
        }
    }
}
