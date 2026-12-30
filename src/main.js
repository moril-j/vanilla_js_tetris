// DOM wiring: rendering, keyboard/touch input, HUD, settings, PWA.

import './style.css';
import { Game, WIDTH, HEIGHT } from './game.js';
import { createPiece } from './core.js';
import { themes } from './themes.js';
import { loadSettings, saveSettings, loadBest, saveBest } from './storage.js';

const canvas = document.getElementById('tetris');
const ctx = canvas.getContext('2d');
ctx.scale(20, 20);

const queueCanvas = document.getElementById('tetrominoes_queue');
const queueCtx = queueCanvas.getContext('2d');
queueCtx.scale(40, 40);

const holdCanvas = document.getElementById('tetrominoes_hold');
const holdCtx = holdCanvas.getContext('2d');
holdCtx.scale(40, 40);

const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const levelEl = document.getElementById('level');
const linesEl = document.getElementById('lines');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySub = document.getElementById('overlay-sub');
const overlayBtn = document.getElementById('overlay-btn');
const settingsDialog = document.getElementById('settings');
const themeSelect = document.getElementById('theme-select');
const ghostToggle = document.getElementById('ghost-toggle');
const gridToggle = document.getElementById('grid-toggle');

const game = new Game();
let settings = loadSettings();
if (!themes[settings.theme]) settings.theme = 'neon';
let best = loadBest();
let newBest = false;
let bestSaved = true;
let pausedBySettings = false;

// ---------------------------------------------------------------- themes

function applyTheme() {
    const theme = themes[settings.theme];
    const root = document.documentElement;
    for (const [key, value] of Object.entries(theme.css)) {
        root.style.setProperty(`--${key}`, value);
    }
    document.querySelector('meta[name="theme-color"]').content = theme.css.bg;
}

// ------------------------------------------------------------- rendering

function drawCell(c, x, y, color, alpha = 1) {
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.fillRect(x, y, 1, 1);
    // Bevel: light top-left edges, dark bottom-right edges.
    c.fillStyle = 'rgba(255, 255, 255, 0.28)';
    c.fillRect(x, y, 1, 0.12);
    c.fillRect(x, y, 0.12, 1);
    c.fillStyle = 'rgba(0, 0, 0, 0.28)';
    c.fillRect(x, y + 0.88, 1, 0.12);
    c.fillRect(x + 0.88, y, 0.12, 1);
    c.globalAlpha = 1;
}

function drawMatrix(c, matrix, offsetX, offsetY, alpha = 1) {
    const colors = themes[settings.theme].colors;
    matrix.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value !== 0) {
                drawCell(c, x + offsetX, y + offsetY, colors[value], alpha);
            }
        });
    });
}

function draw() {
    const theme = themes[settings.theme];
    ctx.fillStyle = theme.board;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    if (settings.grid) {
        ctx.strokeStyle = theme.grid;
        ctx.lineWidth = 0.03;
        ctx.beginPath();
        for (let x = 1; x < WIDTH; ++x) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, HEIGHT);
        }
        for (let y = 1; y < HEIGHT; ++y) {
            ctx.moveTo(0, y);
            ctx.lineTo(WIDTH, y);
        }
        ctx.stroke();
    }

    drawMatrix(ctx, game.arena, 0, 0);

    if (game.state === 'clearing') {
        const t = game.clearing.timer / Game.CLEAR_MS;
        ctx.fillStyle = `rgba(255, 255, 255, ${0.9 * (1 - t)})`;
        for (const y of game.clearing.rows) {
            ctx.fillRect(0, y, WIDTH, 1);
        }
    } else if (game.state !== 'over') {
        if (settings.ghost) {
            const gy = game.ghostY;
            if (gy > game.player.pos.y) {
                drawMatrix(ctx, game.player.matrix, game.player.pos.x, gy, 0.22);
            }
        }
        drawMatrix(ctx, game.player.matrix, game.player.pos.x, game.player.pos.y);
    }
}

function drawQueue() {
    const theme = themes[settings.theme];
    queueCtx.fillStyle = theme.board;
    queueCtx.fillRect(0, 0, queueCanvas.width / 40, queueCanvas.height / 40);
    game.queue.forEach((type, index) => {
        const matrix = createPiece(type);
        const offsetX = (5 - matrix[0].length) / 2;
        const offsetY = index * 4 + (4 - matrix.length) / 2;
        drawMatrix(queueCtx, matrix, offsetX, offsetY);
    });
}

function drawHold() {
    const theme = themes[settings.theme];
    holdCtx.fillStyle = theme.board;
    holdCtx.fillRect(0, 0, holdCanvas.width / 40, holdCanvas.height / 40);
    if (game.hold) {
        const matrix = createPiece(game.hold);
        const offsetX = (5 - matrix[0].length) / 2;
        const offsetY = (5 - matrix.length) / 2;
        drawMatrix(holdCtx, matrix, offsetX, offsetY, game.canHold ? 1 : 0.4);
    }
}

// ------------------------------------------------------------------- HUD

function setText(el, value) {
    const text = String(value);
    if (el.textContent !== text) el.textContent = text;
}

function updateHud() {
    setText(scoreEl, game.score);
    setText(bestEl, best);
    setText(levelEl, game.level);
    setText(linesEl, game.lines);
}

function updateOverlay() {
    if (game.state === 'paused') {
        overlayTitle.textContent = 'Paused';
        overlaySub.textContent = 'Press P or tap to resume';
        overlayBtn.textContent = 'Resume';
        overlay.hidden = false;
    } else if (game.state === 'over') {
        overlayTitle.textContent = 'Game Over';
        overlaySub.textContent = `Score ${game.score}${newBest ? ' — new best!' : ''}`;
        overlayBtn.textContent = 'Play again';
        overlay.hidden = false;
    } else {
        overlay.hidden = true;
    }
}

function restart() {
    game.reset();
    newBest = false;
    bestSaved = false;
}

overlayBtn.addEventListener('click', () => {
    if (game.state === 'paused') game.togglePause();
    else if (game.state === 'over') restart();
});

// -------------------------------------------------------------- keyboard

const NO_REPEAT = new Set([
    'Space', 'KeyC', 'ShiftLeft', 'ShiftRight', 'KeyP', 'KeyR', 'Enter', 'Escape',
    'ArrowUp', 'KeyW', 'KeyX', 'KeyQ', 'KeyZ',
]);

document.addEventListener('keydown', event => {
    if (settingsDialog.open) return;
    if (event.repeat && NO_REPEAT.has(event.code)) return;

    switch (event.code) {
        case 'ArrowLeft':
            event.preventDefault();
            game.move(-1);
            break;
        case 'ArrowRight':
            event.preventDefault();
            game.move(1);
            break;
        case 'ArrowDown':
            event.preventDefault();
            game.softDrop();
            break;
        case 'ArrowUp':
        case 'KeyW':
        case 'KeyX':
            event.preventDefault();
            game.rotate(1);
            break;
        case 'KeyQ':
        case 'KeyZ':
            game.rotate(-1);
            break;
        case 'Space':
            event.preventDefault();
            if (game.state === 'over') restart();
            else game.hardDrop();
            break;
        case 'KeyC':
        case 'ShiftLeft':
        case 'ShiftRight':
            game.holdPiece();
            break;
        case 'KeyP':
            game.togglePause();
            break;
        case 'Escape':
            if (game.state === 'playing' || game.state === 'paused') game.togglePause();
            break;
        case 'KeyR':
            restart();
            break;
        case 'Enter':
            if (game.state === 'over') restart();
            break;
    }
});

// --------------------------------------------------------- touch buttons

const touchActions = {
    left: () => game.move(-1),
    right: () => game.move(1),
    down: () => game.softDrop(),
    rotate: () => game.rotate(1),
    drop: () => game.hardDrop(),
    hold: () => game.holdPiece(),
};

if (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) {
    document.body.classList.add('touch');
}

document.querySelectorAll('#touch button').forEach(btn => {
    const action = btn.dataset.action;
    let delayTimer = null;
    let repeatTimer = null;
    const stop = () => {
        clearTimeout(delayTimer);
        clearInterval(repeatTimer);
    };
    btn.addEventListener('pointerdown', event => {
        event.preventDefault();
        btn.setPointerCapture(event.pointerId);
        touchActions[action]();
        if (action === 'left' || action === 'right' || action === 'down') {
            delayTimer = setTimeout(() => {
                repeatTimer = setInterval(touchActions[action], 70);
            }, 220);
        }
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(name =>
        btn.addEventListener(name, stop));
});

// ------------------------------------------------- swipe/tap on the board

let pointer = null;

canvas.addEventListener('pointerdown', event => {
    if (game.state === 'over') { restart(); return; }
    if (game.state === 'paused') { game.togglePause(); return; }
    pointer = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastY: event.clientY,
        accX: 0,
        accY: 0,
        moved: 0,
        time: performance.now(),
    };
    canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener('pointermove', event => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const cell = canvas.clientWidth / WIDTH;
    const dx = event.clientX - pointer.lastX;
    const dy = event.clientY - pointer.lastY;
    pointer.lastX = event.clientX;
    pointer.lastY = event.clientY;
    pointer.accX += dx;
    pointer.accY += dy;
    pointer.moved += Math.abs(dx) + Math.abs(dy);
    while (pointer.accX >= cell) { game.move(1); pointer.accX -= cell; }
    while (pointer.accX <= -cell) { game.move(-1); pointer.accX += cell; }
    while (pointer.accY >= cell) { game.softDrop(); pointer.accY -= cell; }
    if (pointer.accY < 0) pointer.accY = 0;
});

canvas.addEventListener('pointerup', event => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const dt = performance.now() - pointer.time;
    const dx = event.clientX - pointer.startX;
    const dy = event.clientY - pointer.startY;
    if (pointer.moved < 12 && dt < 300) {
        game.rotate(1);
    } else if (dy > 60 && Math.abs(dy) > Math.abs(dx) * 2 && dy / dt > 0.4) {
        game.hardDrop();
    }
    pointer = null;
});

canvas.addEventListener('pointercancel', () => { pointer = null; });
canvas.addEventListener('contextmenu', event => event.preventDefault());

// -------------------------------------------------------------- settings

for (const [id, theme] of Object.entries(themes)) {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = theme.label;
    themeSelect.appendChild(option);
}
themeSelect.value = settings.theme;
ghostToggle.checked = settings.ghost;
gridToggle.checked = settings.grid;

document.getElementById('settings-btn').addEventListener('click', () => {
    pausedBySettings = game.state === 'playing';
    if (pausedBySettings) game.togglePause();
    settingsDialog.showModal();
});

settingsDialog.addEventListener('close', () => {
    if (pausedBySettings && game.state === 'paused') game.togglePause();
    pausedBySettings = false;
});

themeSelect.addEventListener('change', () => {
    settings.theme = themeSelect.value;
    saveSettings(settings);
    applyTheme();
});

ghostToggle.addEventListener('change', () => {
    settings.ghost = ghostToggle.checked;
    saveSettings(settings);
});

gridToggle.addEventListener('change', () => {
    settings.grid = gridToggle.checked;
    saveSettings(settings);
});

// ------------------------------------------------------------- main loop

document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.state === 'playing') game.togglePause();
});

window.addEventListener('pagehide', () => saveBest(best));

let lastTime = performance.now();
function frame(now) {
    const deltaTime = Math.min(now - lastTime, 100);
    lastTime = now;

    game.tick(deltaTime);

    if (game.score > best) {
        best = game.score;
        newBest = true;
        bestSaved = false;
    }
    if (game.state === 'over' && !bestSaved) {
        saveBest(best);
        bestSaved = true;
    }

    draw();
    drawQueue();
    drawHold();
    updateHud();
    updateOverlay();
    requestAnimationFrame(frame);
}

applyTheme();
requestAnimationFrame(frame);

// ---------------------------------------------------- service worker/PWA

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker
            .register(`${import.meta.env.BASE_URL}sw.js`)
            .catch(() => { /* offline support is progressive enhancement */ });
    });
}
