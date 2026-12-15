# Cairo Taxi 4.0 — lab paths

Independent browser-test paths, one per team. Each team pushes only its own folder.

| path | owner |
|---|---|
| `cairo-taxi-4-lab/physics/` | physics (Rapier wheels, suspension, controls) |
| `cairo-taxi-4-lab/street/`  | Egyptian street (asphalt, sidewalks, facades, signs) |
| `cairo-taxi-4-lab/mobile/`  | mobile (touch controls, HUD, 390 width) |

Live base: https://zayroclips.github.io/cairo-taxi/cairo-taxi-4-lab/

Rules:
- Push to `main`, your folder only: `git add cairo-taxi-4-lab/<yours> && git commit -m "..." && git push origin HEAD:main`
- `git pull --rebase` before you push. Never force-push, never touch `js/`, `index.html`, `sw.js`, `packaging/` at the repo root (that is live 3.1.0).
- GitHub Pages caches for ~10 min: test with `?p=$(date +%s)` on the URL to bust cache.
- After pushing, wait ~30 s then open your path to confirm.
