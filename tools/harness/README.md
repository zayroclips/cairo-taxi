# Cairo Taxi render harness

Headless screenshots of the real game, used to check every visual change before it is pushed.
Boot in headless Chrome with swiftshader takes about 35 seconds, so one shot per run is normal.

## One-time setup

```
cd tools/harness && npm i puppeteer-core@23
```

## Serve the repo and shoot one frame

`shot.js` starts its own static server on the folder it is given (default `/downloads/ct/premium`),
boots the game, runs a setup script inside the page, then saves a PNG.

```
# mirror the repo somewhere the server can read (or point --root at a checkout)
cp -r . /downloads/ct/premium
node tools/harness/shot.js tools/harness/s_pl.js /downloads/shots/player.png --root /downloads/ct/premium
```

The setup script is plain JS evaluated in the page and runs after `CT.boot()` finished. It can be async
and its return value is printed as JSON next to the collected console and page errors.

## Rules that save an hour

- Headless renders at about 1 fps, so never wait on real time. Drive the game with
  `for (...) { CT.game.step(dt); CT.SYS.update(dt); }`.
- `CT.game.car` is the physics state; the player mesh is `CT.game.pm.g` and only exists after
  `CT.ui.startGame('free', {skipIntro:true})`. Call `G.render(dt)` once to place the meshes, then
  freeze the loop with `W.renderer.render = function(){}` before `page.screenshot`.
- To shoot your own camera: set `W.camera.position/lookAt`, call `W.renderer.render(W.scene, cam)`,
  then freeze. Keep a bound copy of the original render if you need it again.
- Finish CSS animations with `document.getAnimations().forEach(a => a.finish())` before capturing.

## Other scripts

- `live.js` loads the live GitHub Pages build and reports boot state, draw calls and any page errors.
  Run it after a push; Pages caches js for ten minutes, so a stale result right after a push is normal.
- `s_*.js` are ready-made setups: `s_pl.js` player taxi close-up, `s_fleet.js` all four car types in a
  row, `s_drive.js` real chase-cam gameplay after driving for a few seconds, `s_car.js` nearest traffic car.
- `shot2.js` runs several named shots from one page session (`jobs_cars.js` is an example) - useful when
  you want a set of angles without paying the boot cost repeatedly.
