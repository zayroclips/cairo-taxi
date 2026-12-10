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

## Notes for whoever works on this next

### The visible build tag
`js/config.js` holds `version` and `build`. Both are shown in the tools panel and in a small label in the
bottom-left corner of the game, so a screenshot names the code it runs. `build` is never typed by hand:
`packaging/tag.sh` stamps it with the short git sha of the commit whose code this is (plus `-dirty` when the
tree has uncommitted changes), and `assemble.sh` runs it automatically. The flow is: change code, commit,
run `sh packaging/tag.sh`, commit the stamped `config.js`, push. The label then names the code commit, which
is the same tree the publish snapshots. A generation number cannot be baked in before the build, because
the generation only exists once `file publish` returns; the sha is the same identity, one step earlier.


### Pushing a change
The GitHub token is only reachable from the workspace box: `tools vault write-file --name 'GitHub token - zayroclips' --key password --return-channel imessage`
returns a path under /home/sandbox/.vault/... that exists in the workspace box, not in the tools box.
Push from the workspace box with a GIT_ASKPASS script that cats that path for the password and echoes
`x-access-token` for the username, then delete the script and the .vault directory.

### Taking a still of the running game
`tools cloud_browser screenshot` times out (30 s deadline) while the game's render loop is running, and
freezing the loop makes it return a stale frame. What works is reading pixels inside the page:

    const gl = W.renderer.getContext();
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    // draw into a 2D canvas flipped vertically (readPixels is bottom-up), scale down,
    // return canvas.toDataURL('image/jpeg', .9)

then base64-decode the returned string to a .jpg. `renderer.setSize(960, 540)` first keeps it fast.
Never judge a change from `drawImage` of the WebGL canvas: that returns a stale frame.

### Procedural textures
Two surfaces built from procedural textures have silently rendered nothing: the asphalt road noise and
the car contact-shadow blob (both built with the canvas `tex()` helper, both came out empty). Prefer
DataTexture or vertex colours, and verify the surface actually draws before trusting it.

### The page caches js for about ten minutes
A query string on the page URL does not bust it. Only a fresh cloud browser lease reliably shows a new
build. Before judging a change, confirm the new code is actually live (for example, count the meshes
you just added). Two false readings in one day came from judging a stale build.
