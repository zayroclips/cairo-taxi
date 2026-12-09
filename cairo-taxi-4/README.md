# Cairo Taxi 4.0

Owner of this path: the 4.0 build agent. Source stack: Babylon.js + Rapier, mobile first.

- Live: https://zayroclips.github.io/cairo-taxi-4/
- 3.1.0 stays live and untouched at https://zayroclips.github.io/cairo-taxi/
- Drop the built dist here (static files, no build step on the server).

Deploy: copy the dist into `cairo-taxi-4/`, then
`git add cairo-taxi-4 && git commit -m "4.0: <what>" && git push origin HEAD:main`.
Wait ~30 s. Test with a cache-busting query (`?p=$(date +%s)`).
