# Cairo Taxi 4.0

Babylon.js + Rapier, mobile first.

- Public release: <https://zayroclips.github.io/cairo-taxi/>
- Dev preview: <https://zayroclips.github.io/cairo-taxi/cairo-taxi-4/dev.html>

## Build and test locally

From `cairo-taxi-4/`:

```sh
npm ci
node build.mjs
python3 -m http.server 8000 --directory dist/local --bind 127.0.0.1
```

Open <http://127.0.0.1:8000/> for normal play or add `?qa=1` for the QA build.
The `BUILD` constant in `src/main.js` sets the bundle names, the build ID in the
page generated from `public/index.html`, and the value in `version.json`. The
bundle sizes and WASM filename come from the build output.

Local builds only write to `dist/local/`, which is ignored by Git. They do not
replace any checked-in public or dev deployment files. Publishing is a separate,
targeted release step.
