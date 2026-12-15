/**
 * Cairo Taxi 4.0 — vehicle physics bench (Node).
 *
 * Thin CLI around src/vehicle/measure.js, which is the single source of truth
 * for every scenario: the browser lab runs the same functions, so the numbers
 * are comparable between the two.
 *
 *   node bench.mjs                  # taxi profile, table
 *   node bench.mjs --profile microbus
 *   node bench.mjs --json           # machine readable
 */

import RAPIER from "@dimforge/rapier3d-compat";
import { createVehicle, PROFILES } from "../../src/vehicle/vehicle.js";
import { runBench, formatBench } from "../../src/vehicle/measure.js";

await RAPIER.init();

const args = process.argv.slice(2);
const profileArg = args.indexOf("--profile");
const profile = profileArg >= 0 ? args[profileArg + 1] : "taxi";

const results = runBench(RAPIER, { createVehicle, PROFILES }, { profile });

if (args.includes("--json")) {
  console.log(JSON.stringify(results, null, 2));
} else {
  console.log(formatBench(results));
}
