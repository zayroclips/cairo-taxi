# Cairo Taxi — تاكسي القاهرة

نسخة تجريبية من لعبة سواقة ثلاثية الأبعاد على كورنيش النيل، بتشتغل في المتصفح.
A 3D browser driving game set on Cairo's Nile corniche. Plain HTML, CSS and JavaScript with Three.js r128 bundled locally: no build step, no server-side code, no network access needed at runtime.

Version 2.4.0.

## Run it locally

Any static file server works. From this folder:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

Opening `index.html` straight from disk also works in most browsers, but a local server is the reliable option.

## Controls

| Key | Action |
| --- | --- |
| `W` / `Up` | Accelerate |
| `S` / `Down` | Brake / reverse |
| `A` `D` / `Left` `Right` | Steer |
| `Space` | Handbrake (drift) |
| `Shift` | Turbo |
| `H` | Horn |
| `R` | Radio |
| `M` | Mute |
| `V` | Fullscreen |
| `Esc` / `P` | Pause |

Touch buttons appear automatically on phones.

## What is in the folder

```
index.html         page and HUD markup
css/style.css      menus and HUD styling
js/loader.js       loads Three.js and the game modules
js/config.js       game numbers (fares, fuel, quality) - safe to edit
js/data.js         cars, passengers, districts, destinations
js/map.js          street grid and signals
js/world.js        the 3D city: roads, pavements, Nile wall, buildings, signs
js/vehicles.js     car models and driving physics
js/traffic.js      traffic AI          js/peds.js   pedestrians
js/fx.js           effects             js/game.js   modes, trips, missions, race
js/ui.js           menus, HUD, mini-map
js/audio.js        sound and radio     js/save.js   saving and settings
js/main.js         boot and the main loop
libs/three.min.js  Three.js r128, bundled so the game runs without internet
ATTRIBUTION.txt    map data credit and licence terms (OpenStreetMap / ODbL)
```

## Map data credit

`ATTRIBUTION.txt` holds the required OpenStreetMap / ODbL credit and licence terms. The credit line is not displayed on screen yet; it has to be shown before a public release.

## Licence

Game code: MIT, see `LICENSE`. Map data: see `ATTRIBUTION.txt`.
