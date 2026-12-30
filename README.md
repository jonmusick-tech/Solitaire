# Solitaire: Free, No Ads

Classic Klondike Solitaire in one self-contained HTML file. Free forever. No ads, no subscription, no tracking, no network requests.

Made by Jon Musick. Licensed under the MIT License (see `LICENSE`).

Play at [https://jonmusick-tech.github.io/Solitaire/](https://jonmusick-tech.github.io/Solitaire/).

## Play

Open `index.html` in any modern browser, or host the repo root on GitHub Pages.

## Features

- Klondike with Draw 1 or Draw 3, unlimited undo, restart deal, hints, and auto-complete
- Drag and tap-to-move with mouse or touch
- Optional winnable deals, plus a Daily Deal with a local streak
- Saved game that survives reloads
- Dark, light, or automatic appearance
- Vector card faces, illustrated courts, six card backs, and four table felts
- Win cascade, local stats, and streaks stored only on the device
- Keyboard: `U` undo, `H` hint, `N` new game, `D` or Space draw, `A` auto-complete, `M` mute, `Esc` close dialogs

## Develop

The game is the single file `index.html`. There is no build step.

Playwright checks live in `test/e2e.js`:

```bash
npm install
npx playwright install chromium
npm test
```

## License

MIT, copyright 2026 Jon Musick.
