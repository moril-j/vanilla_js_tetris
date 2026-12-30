# Tetris — Vanilla JS

A classic Tetris built with plain JavaScript and `<canvas>`, bundled with Vite.
No frameworks, no runtime dependencies — and it works offline as a PWA.

## Features

- **Modern gameplay**: hold piece, hard drop, ghost piece, 7-bag randomizer,
  wall kicks, next-queue preview (5 pieces)
- **Responsive controls**: built-in auto-repeat for held move keys (DAS/ARR),
  independent of the OS key-repeat settings and adjustable in the settings dialog
- **Scoring**: 100/300/500/800 × level for 1–4 lines, +1 per soft-dropped cell,
  +2 per hard-dropped cell; high score persisted in `localStorage`
- **Levels**: speed increases every 10 lines
- **Pause & game over** overlays, auto-pause when the tab is hidden
- **Themes**: Neon (classic), Game Boy, Ocean, Sunset — plus ghost/grid toggles
  and repeat timing in the settings dialog, all persisted
- **Responsive**: scales to fit phones and desktops
- **Touch controls**: on-screen buttons plus swipe/drag/tap gestures on the board
- **PWA**: installable, plays with no network after the first visit
- **Tested**: pure game logic covered by unit tests (`node --test`, zero test deps)

## Controls

| Action        | Keyboard                  | Touch                          |
| ------------- | ------------------------- | ------------------------------ |
| Move          | `←` / `→`                 | Drag horizontally / ◀ ▶ buttons |
| Soft drop     | `↓`                       | Drag down / ▼ button           |
| Hard drop     | `Space`                   | Flick down / ⤓ button          |
| Rotate        | `↑` / `W` / `X` (CW), `Q` / `Z` (CCW) | Tap board / ⟳ button |
| Hold          | `C` / `Shift`             | ⇄ button                       |
| Pause         | `P` / `Esc`               | ❚❚ button; tap board to resume |
| Restart       | `R` (or `Enter`/`Space` after game over) | Overlay button / tap board |

## Getting started

Requires Node.js 22.12+.

```sh
npm install
npm run dev       # start the dev server (http://localhost:5173)
```

### Other scripts

```sh
npm test          # run the unit tests (node --test)
npm run build     # production build to dist/
npm run preview   # serve the production build locally
npm run icons     # regenerate the PWA icons in public/icons/
```

## Deployment (GitHub Pages)

The included workflow (`.github/workflows/ci.yml`) runs the tests and build on
every push/PR, and deploys `dist/` to GitHub Pages on every push to `main`.

One-time setup: in the repo go to **Settings → Pages → Build and deployment →
Source: GitHub Actions**. After the next push to `main` the game is live at
`https://<user>.github.io/<repo>/`.

The Vite `base` is set to `./`, so the build works from any path (project pages,
custom domains, or static hosts like Netlify).

## Offline / PWA

In production builds a service worker (`public/sw.js`) precaches the whole app
on the first visit, so the game keeps working with no network. The build
(`vite.config.js`) stamps the worker with the hashed asset names and a per-build
cache name, so each deploy replaces the previous cache.
Browsers will offer "Install app" / "Add to Home Screen".

## Project structure

```
index.html              app shell (canvases, HUD, settings dialog, touch pad)
src/
  core.js               pure logic: pieces, collision, rotation, rows, 7-bag
  game.js               Game state machine (tick, drop, hold, scoring, levels)
  main.js               rendering, keyboard/touch input, settings, PWA hookup
  input.js              auto-repeat (DAS/ARR) for held movement inputs
  themes.js             color themes
  storage.js            localStorage (settings + high score)
  style.css             responsive layout & theming via CSS variables
public/
  sw.js                 service worker (offline cache)
  manifest.webmanifest  PWA manifest
  icons/                generated app icons
scripts/
  generate-icons.mjs    dependency-free PNG icon generator
tests/                  unit tests for core.js, game.js and input.js
```

## Tech stack

Vanilla ES modules + Canvas 2D, [Vite](https://vitejs.dev) for dev/build,
Node's built-in test runner, GitHub Actions for CI/CD.
