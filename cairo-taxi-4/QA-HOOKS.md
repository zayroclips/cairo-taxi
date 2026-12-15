# QA hooks (bundle.b*.qa.js only, `?qa=1`)

All of these exist only in the opt-in QA bundle and use the separate `ct4.qa.*` storage.

- `__qa.chalState()` → `{id, active, remaining, score, best}` for the running challenge, or `{id:null, active:false}` when nothing is running. `best` is in the challenge's own unit (seconds for trials, points for drift, meters for no-damage) or `null`.
- `__qa.chalFinish(id, {seconds} | {score})` → settles the named challenge with the values you pass, applies the real reward path, and returns:
  - `ok`: the result beat the challenge goal
  - `reward`: money added **by this call** (0 if it lost, or if the prize was already collected)
  - `walletBefore` / `walletAfter`
  - `best`: best record after settlement (own unit, or null)
  - `paidNow`: `reward > 0`, i.e. money moved in this call
  - `alreadyPaid`: the prize for this challenge was collected earlier, so this win paid nothing
  The matching challenge has to be started first, and no menu may be open.
- `__qa.raceStart(laps)` → starts a race through the same entry point the game uses (same gate setup, same 3 second countdown, `laps` defaults to 2, clamped 1-5) and returns the fresh race state. Burn the countdown with `__qa.step(3.2, 1/60)` before calling `raceFinish`. Refused while a menu is open.
- `__qa.raceState()` → `{active, lap, gate, elapsed}` for the race in progress.
- `__qa.raceFinish(seconds)` → settles a race that is already running and returns `{seconds, reward, walletBefore, walletAfter, best}`. Refused before the countdown ends.
- `__qa.trafficProbe()` → one row per traffic car: `{model, axis, dir, moving, speed, nodeForward:[x,z], velocity:[x,z], nodeDot, detailForward, detailDot}`. `nodeDot` is the placeholder mesh's forward against the motion direction, `detailDot` the same for the visible glTF detail mesh (`null` when that car is far enough to show its placeholder). A car driving nose-first scores `+1`; anything negative means it is moving tail-first. All 48 rows should read `+1`.
- `__qa.trafficModelProbe()` → one row per loaded glTF traffic model: `{slug, length, width, height, zLo, zHi, heightLowZ, heightHighZ, lowerEnd, yawOffsetDeg, modelPlusZ, travel, plusZDot}`. The glTF files carry no named front/back nodes, so this reports the mesh geometry itself (bounding box plus the tallest point in each end band; the lower end is the bonnet on a normal car) next to the rotation offset applied and the model's +Z against the travel direction. `plusZDot` should be `+1` for every moving car.
- `__qa.radarProbe(kmh)` or `__qa.radarProbe({kmh, lateral, dot})` -> `{requestedKmh, measuredKmh, distanceM, limitKmh, lateralM, laneWidthM, laneHalfM, laneFromM, laneToM, laneCenter, axis, headingDot, sameLane, sameDirection, violation, fine, charged, dryRun}`. The police radar covers only its own lane and its own direction: a car must be within half a lane width of the police lane centre (`|lateral| <= laneHalfM`, i.e. from the kerb line to the centre line) and travelling the same way (`headingDot > 0.5`) to be eligible. Cases: same lane over the limit -> `violation: true`; opposite direction over the limit (`dot: -1`) -> `violation: false`; same lane under the limit -> `violation: false`. `dryRun` means nothing was charged.
- `__qa.speedProbe()` -> `{topKmh, timeToTopS, reverseKmh, brakeFromTopM, nan, minY, capKmh}`. Drives a straight line on the street at x = -176 to the ceiling, brakes from it to a stop (distance in metres), then does a full reverse run to the reverse ceiling. `nan` must stay false and `minY` should stay near ground level.
- `__qa.audioProbe()` → `{started, contextState, sampleRate, currentTime, running, masterGain, categories:{engine,wind,squeal,radio}, voices:{active,limit}, loops:{engineOsc,engineSub,wind,squeal,radioTimer}, limiter:{thresholdDb,ratio}, buffers:[{sampleRate,seconds}], peak, lastError}`. `loops` should read 1 for every running loop and never more, `peak` is the measured output peak (should stay below 1.0 thanks to the limiter), `lastError` is the last audio failure.
- `__qa.chalReset(id)` → clears that challenge's best record **and** its paid flag, so the next win pays again. Test-only.
