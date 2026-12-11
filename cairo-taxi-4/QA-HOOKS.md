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
- `__qa.chalReset(id)` → clears that challenge's best record **and** its paid flag, so the next win pays again. Test-only.
