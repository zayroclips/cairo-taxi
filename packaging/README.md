# packaging — the hosted File build

The published File at https://files.instinct.com/dzin9ov9yt6h is the same game wrapped in the
Instinct Files React shell. This folder holds everything in that project that is not the game itself,
so a clean checkout can rebuild and republish it.

## Rebuild

```
sh packaging/assemble.sh                 # writes /downloads/ct/file-proj
tools file build  --file-id file-01M96W6N3KPTN1V87ZV3TF4SV0 --path /downloads/ct/file-proj --operation-id <unique>
tools file publish --file-id file-01M96W6N3KPTN1V87ZV3TF4SV0 --generation <current> --revision-id <revisionId from build> \
  --operation-id <unique> --preview-images shots/cars-1600.png
```

`assemble.sh` copies `js/` and `libs/three.min.js` in verbatim, so the File and the GitHub Pages build
always run the same code. Never edit files inside the assembled folder; edit the repo and re-assemble.

## What is here and why

- `src/main.tsx` — mounts the React root and sets `data-instinct-full-screen` on `<html>` so the game
  fills the File frame. This attribute is the one thing that must not be dropped.
- `src/App.tsx` — renders the game markup from `start.ts` and calls `startGame()` on mount.
- `src/game/start.ts` — imports the game modules in load order (rewards, challenges, missions, story,
  game, ui, systems, main, upgrade), then `CT.boot()`. There is no `carkit` import any more: the car
  models are procedural now.
- `src/game/three-global.ts` — puts three.js on `window.THREE` before the game scripts run.
- `src/game/game.css`, `src/game/frame.css`, `src/style.css` — the game's own styles plus the File frame.
- `shots/` — preview images for the publish card. `cars-1600.png` is the current hero.

## Divergences from the repo that live only here

- `data-instinct-full-screen` in `src/main.tsx`.
- The `window.__CT3_ALLOW_SW === true` guard before service-worker registration used to be one of
  these. It now lives in `js/upgrade.js` in the repo, so both builds share it.
