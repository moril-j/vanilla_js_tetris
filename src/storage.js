// localStorage helpers. All access is wrapped so the game still works
// when storage is unavailable (private browsing, blocked cookies, ...).

const SETTINGS_KEY = 'tetris.settings.v1';
const BEST_KEY = 'tetris.best.v1';

export const DEFAULT_SETTINGS = {
    theme: 'neon',
    ghost: true,
    grid: true,
};

export function loadSettings() {
    try {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY)) };
    } catch {
        return { ...DEFAULT_SETTINGS };
    }
}

export function saveSettings(settings) {
    try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
        // ignore
    }
}

export function loadBest() {
    try {
        return Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch {
        return 0;
    }
}

export function saveBest(score) {
    try {
        localStorage.setItem(BEST_KEY, String(score));
    } catch {
        // ignore
    }
}
