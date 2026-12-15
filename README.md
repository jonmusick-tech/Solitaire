# Solitaire: Free, No Ads

Classic Klondike Solitaire in one self-contained HTML file. Free forever. No ads, no subscription, no tracking, no network requests.

Made by Jon Musick. Licensed under the MIT License (see `LICENSE`).

## Play

Open `index.html` in any modern browser, or host it on GitHub Pages (repo `jonmusick-tech/Solitaire`, serve from the root of the main branch).

## Features

- Klondike with Draw 1 or Draw 3, unlimited undo, restart deal, hint, and one-tap auto-complete
- Drag and drop with mouse or touch (works on phones). Tap or double-click a card to send it to a foundation
- Daily Deal (seeded by date) with a streak counter
- Cards drawn in SVG, with illustrated J/Q/K, 5 card backs and 3 table themes (Classic Felt, Midnight, Desert Sunset)
- 3D flips, springy drags, arcing foundation moves, sparkles, streak combos, and a win celebration with the classic bouncing-cards cascade, confetti and fireworks
- Synthesized sound effects (Web Audio, no audio files) with a remembered mute toggle, and optional haptics
- Timer, moves, score, and stats (games won, best time, best score, streaks) saved in `localStorage` on your device only
- Respects `prefers-reduced-motion`; keyboard shortcuts: `U` undo, `H` hint, `N` new game, `D` or Space draw, `A` auto-complete, `M` mute, `Esc` close dialogs

## Develop

`index.html` is generated from `src/` by `node build.js`. Edit the files in `src/`, then rebuild. The hand-edited output is also fine; there are no dependencies.

`test/` holds the Playwright checks used for QA (`npm i playwright-core`, serve the folder on port 8123, then `node test/e2e.js`).

## License

MIT, copyright 2026 Jon Musick.
