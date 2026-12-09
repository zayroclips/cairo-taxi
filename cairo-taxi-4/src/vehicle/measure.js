/**
 * Cairo Taxi 4.0 — vehicle measurements.
 *
 * Every scenario here runs the real vehicle module on a real Rapier world at a
 * fixed timestep and returns numbers. It has no Node API and no DOM: the Node
 * bench (tools/vehicle-bench/bench.mjs) and the browser lab
 * (lab/physics/index.html) call the same functions, so a figure measured in
 * Node and a figure measured in the browser are the same measurement.
 *
 *   import { runBench } from "./measure.js";
 *   const results = await runBench(RAPIER, { createVehicle, PROFILES }, { profile: "taxi" });
 */

const G = 9.81;
const DEG = 180 / Math.PI;

const now = () =>
  typeof performance !== "undefined" && performance.now
    ? performance.now()
    : Date.now();

const kmh = (ms) => ms * 3.6;

function makeWorld(RAPIER, dt) {
  const world = new RAPIER.World({ x: 0, y: -G, z: 0 });
  world.timestep = dt;
  const ground = world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0)
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(3000, 0.5, 3000).setFriction(0.9),
    ground
  );
  return world;
}

function spawn(RAPIER, api, world, dt, opts = {}) {
  const v = api.createVehicle(RAPIER, world, opts);
  v.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 0 });
  for (let i = 0; i < 120; i++) {
    v.step(dt);
    world.step();
  }
  return v;
}

function speedController(v, targetKmh) {
  const s = kmh(Math.abs(v.state.forwardSpeed));
  const err = targetKmh - s;
  if (err > 0.5) v.setInput({ throttle: Math.min(1, err / 12), brake: 0 });
  else if (err < -0.5) v.setInput({ throttle: 0, brake: Math.min(1, -err / 12) });
  else v.setInput({ throttle: 0, brake: 0 });
}

function runTo(v, world, dt, targetKmh, maxS = 60) {
  let t = 0;
  while (kmh(v.state.speed) < targetKmh && t < maxS) {
    v.setInput({ throttle: 1, brake: 0 });
    v.step(dt);
    world.step();
    t += dt;
  }
  return t;
}

/* ------------------------------------------------------------------ */

function testRest(RAPIER, api, dt) {
  const world = makeWorld(RAPIER, dt);
  const v = spawn(RAPIER, api, world, dt);
  const t = v.body.translation();
  const load = v.wheels.reduce((a, w) => a + w.normalForce, 0);
  const mass = v.body.mass();
  return {
    massKg: Math.round(mass),
    weightN: Math.round(mass * G),
    totalLoadN: Math.round(load),
    rideHeightM: +t.y.toFixed(3),
    wheelCompressionM: v.wheels.map((w) => +w.compression.toFixed(4)),
    wheelLoadN: v.wheels.map((w) => Math.round(w.normalForce)),
    grounded: v.state.groundedWheels,
    residualSpeedMs: +Math.hypot(v.state.lateralSpeed, v.state.forwardSpeed).toFixed(5),
    residualYawRateDegS: +(v.state.yawRate * DEG).toFixed(4),
  };
}

function testAccel(RAPIER, api, dt) {
  const world = makeWorld(RAPIER, dt);
  const v = spawn(RAPIER, api, world, dt);
  v.setInput({ throttle: 1, brake: 0, steer: 0 });
  let t = 0;
  let t60 = null;
  let t100 = null;
  let d100 = 0;
  const start = v.body.translation();
  const samples = [];
  let topSpeed = 0;
  let stillFor = 0;
  let topT = null;
  const speedLog = [];
  while (t < 120) {
    v.step(dt);
    world.step();
    t += dt;
    const s = kmh(v.state.speed);
    const p = v.body.translation();
    const d = Math.hypot(p.x - start.x, p.z - start.z);
    if (t60 === null && s >= 60) t60 = t;
    if (t100 === null && s >= 100) {
      t100 = t;
      d100 = d;
    }
    if (t <= 12 && Math.abs(t % 1) < dt / 2) {
      samples.push([+t.toFixed(0), Math.round(s)]);
    }
    if (s > topSpeed) topSpeed = s;
    speedLog.push([t, s]);
    const back = speedLog.find((row) => row[0] >= t - 2);
    if (back && s - back[1] < 0.5) stillFor += dt;
    else stillFor = 0;
    if (stillFor > 2 && t > 5) {
      topT = t;
      break;
    }
  }
  return {
    zeroTo60KmhS: t60 === null ? null : +t60.toFixed(2),
    zeroTo100KmhS: t100 === null ? null : +t100.toFixed(2),
    distanceTo100M: +d100.toFixed(1),
    topSpeedKmh: +topSpeed.toFixed(1),
    topSpeedAtS: topT === null ? null : +topT.toFixed(1),
    curve: samples,
  };
}

function testBrake(RAPIER, api, dt) {
  const world = makeWorld(RAPIER, dt);
  const v = spawn(RAPIER, api, world, dt);
  runTo(v, world, dt, 100);
  for (let i = 0; i < Math.round(1 / dt); i++) {
    speedController(v, 100);
    v.step(dt);
    world.step();
  }
  const p0 = v.body.translation();
  const speed0 = kmh(v.state.speed);
  let d = 0;
  let prevSpeed = v.state.speed;
  let peakDecel = 0;
  let tb = 0;
  while (v.state.speed > 0.5 && tb < 20) {
    v.setInput({ throttle: 0, brake: 1 });
    v.step(dt);
    world.step();
    tb += dt;
    const p = v.body.translation();
    d = Math.hypot(p.x - p0.x, p.z - p0.z);
    const decel = (prevSpeed - v.state.speed) / dt;
    peakDecel = Math.max(peakDecel, decel);
    prevSpeed = v.state.speed;
  }
  return {
    fromKmh: +speed0.toFixed(1),
    brakingDistanceM: +d.toFixed(1),
    brakingTimeS: +tb.toFixed(2),
    peakDecelG: +(peakDecel / G).toFixed(2),
    meanDecelG: +(speed0 / 3.6 / tb / G).toFixed(2),
  };
}

/** steady-state sweep: lateral g, radius, roll and drift against steering input */
function testCornerSweep(RAPIER, api, dt, speedKmh) {
  const world = makeWorld(RAPIER, dt);
  const v = spawn(RAPIER, api, world, dt);
  runTo(v, world, dt, speedKmh);
  const rows = [];
  for (const steer of [0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.55, 0.7, 0.85, 1.0]) {
    let acc = 0;
    let yaw = 0;
    let roll = 0;
    let drift = 0;
    let n = 0;
    const steps = Math.round(7 / dt);
    for (let i = 0; i < steps; i++) {
      speedController(v, speedKmh);
      v.setInput({ steer });
      v.step(dt);
      world.step();
      if (i > steps * 0.6) {
        acc += (v.state.speed * Math.abs(v.state.yawRate)) / G;
        yaw += Math.abs(v.state.yawRate);
        roll += Math.abs(v.state.roll);
        drift += Math.abs(v.state.driftAngle);
        n++;
      }
    }
    rows.push({
      steerInput: steer,
      steerAngleDeg: +(v.steerAngle * DEG).toFixed(1),
      lateralG: +(acc / n).toFixed(2),
      yawRateDegS: +((yaw / n) * DEG).toFixed(1),
      radiusM: yaw > 0.02 ? +(v.state.speed / (yaw / n)).toFixed(1) : null,
      rollDeg: +((roll / n) * DEG).toFixed(2),
      driftDeg: +((drift / n) * DEG).toFixed(2),
      speedKmh: +kmh(v.state.speed).toFixed(1),
    });
  }
  const lin = rows.filter((r) => r.lateralG > 0.05 && r.lateralG <= 0.35);
  let gradient = null;
  if (lin.length >= 2) {
    const n = lin.length;
    const sx = lin.reduce((a, r) => a + r.lateralG, 0);
    const sy = lin.reduce((a, r) => a + r.steerAngleDeg, 0);
    const sxy = lin.reduce((a, r) => a + r.lateralG * r.steerAngleDeg, 0);
    const sxx = lin.reduce((a, r) => a + r.lateralG * r.lateralG, 0);
    gradient = +((n * sxy - sx * sy) / (n * sxx - sx * sx)).toFixed(1);
  }
  const max = rows.reduce((a, r) => (r.lateralG > a.lateralG ? r : a), rows[0]);
  return {
    speedKmh,
    understeerGradientDegPerG: gradient,
    maxLateralG: max.lateralG,
    maxLateralGSteerDeg: max.steerAngleDeg,
    maxRollDeg: +Math.max(...rows.map((r) => r.rollDeg)).toFixed(2),
    rows,
  };
}

/** step steer: how fast the yaw rate arrives and how much it overshoots */
function testStepSteer(RAPIER, api, dt, speedKmh, steer) {
  const world = makeWorld(RAPIER, dt);
  const v = spawn(RAPIER, api, world, dt);
  runTo(v, world, dt, speedKmh);
  for (let i = 0; i < Math.round(1 / dt); i++) {
    speedController(v, speedKmh);
    v.step(dt);
    world.step();
  }
  const samples = [];
  let peakYaw = 0;
  let peakRoll = 0;
  let t = 0;
  const total = 3;
  for (let i = 0; i < total / dt; i++) {
    speedController(v, speedKmh);
    v.setInput({ steer });
    v.step(dt);
    world.step();
    t += dt;
    const yaw = Math.abs(v.state.yawRate) * DEG;
    samples.push([+t.toFixed(2), +yaw.toFixed(2)]);
    peakYaw = Math.max(peakYaw, yaw);
    peakRoll = Math.max(peakRoll, Math.abs(v.state.roll) * DEG);
  }
  const tail = samples.filter(([tt]) => tt > total * 0.7);
  const steady = tail.reduce((a, s) => a + s[1], 0) / tail.length;
  let rise = null;
  const win = 5;
  for (let i = win; i < samples.length; i++) {
    let s = 0;
    for (let k = i - win; k < i; k++) s += samples[k][1];
    if (s / win >= 0.9 * steady) {
      rise = samples[i][0];
      break;
    }
  }
  return {
    speedKmh,
    steerInput: steer,
    steadyYawRateDegS: +steady.toFixed(1),
    peakYawRateDegS: +peakYaw.toFixed(1),
    overshootPct: steady > 0 ? +((peakYaw / steady - 1) * 100).toFixed(1) : null,
    riseTime90S: rise,
    peakRollDeg: +peakRoll.toFixed(2),
  };
}

function testStability(RAPIER, api, dt) {
  const world = makeWorld(RAPIER, dt);
  const v = spawn(RAPIER, api, world, dt);
  runTo(v, world, dt, 100);
  for (let i = 0; i < Math.round(1 / dt); i++) {
    speedController(v, 100);
    v.step(dt);
    world.step();
  }
  const impulse = 3500 * 0.25;
  v.body.applyImpulse({ x: impulse, y: 0, z: 0 }, true);
  let peakRoll = 0;
  let peakLat = 0;
  let settle = null;
  let tt = 0;
  while (tt < 6) {
    speedController(v, 100);
    v.step(dt);
    world.step();
    tt += dt;
    peakRoll = Math.max(peakRoll, Math.abs(v.state.roll));
    peakLat = Math.max(peakLat, Math.abs(v.state.lateralSpeed));
    if (settle === null && tt > 0.5 && Math.abs(v.state.lateralSpeed) < 0.25) {
      settle = tt;
    }
  }
  return {
    shoveImpulseNs: Math.round(impulse),
    peakRollDeg: +(peakRoll * DEG).toFixed(2),
    peakLateralSpeedMs: +peakLat.toFixed(2),
    settleTimeS: settle === null ? null : +settle.toFixed(2),
    yawDriftDeg: +(Math.abs(v.state.driftAngle) * DEG).toFixed(2),
    massKg: Math.round(v.body.mass()),
  };
}

function testHandbrake(RAPIER, api, dt) {
  const world = makeWorld(RAPIER, dt);
  const v = spawn(RAPIER, api, world, dt);
  runTo(v, world, dt, 60);
  let peakDrift = 0;
  let peakYaw = 0;
  let peakRoll = 0;
  for (let i = 0; i < 2.5 / dt; i++) {
    v.setInput({ throttle: 0, brake: 0, steer: 0.55, handbrake: 1 });
    v.step(dt);
    world.step();
    peakDrift = Math.max(peakDrift, Math.abs(v.state.driftAngle));
    peakYaw = Math.max(peakYaw, Math.abs(v.state.yawRate));
    peakRoll = Math.max(peakRoll, Math.abs(v.state.roll));
  }
  return {
    entryKmh: 60,
    peakDriftAngleDeg: +(peakDrift * DEG).toFixed(1),
    peakYawRateDegS: +(peakYaw * DEG).toFixed(1),
    peakRollDeg: +(peakRoll * DEG).toFixed(2),
    exitSpeedKmh: +kmh(v.state.speed).toFixed(1),
  };
}

function testBump(RAPIER, api, dt, heightM, speedKmh) {
  const world = makeWorld(RAPIER, dt);
  const curb = world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(0, heightM / 2, 25)
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(4, heightM / 2, 0.6).setFriction(0.9),
    curb
  );
  const v = spawn(RAPIER, api, world, dt, { position: { x: 0, y: 1.2, z: 0 } });
  runTo(v, world, dt, speedKmh);
  let peakPitch = 0;
  let peakRoll = 0;
  let peakVert = 0;
  let airborne = 0;
  let prevVy = v.body.linvel().y;
  for (let i = 0; i < 4 / dt; i++) {
    speedController(v, speedKmh);
    v.step(dt);
    world.step();
    const vy = v.body.linvel().y;
    peakVert = Math.max(peakVert, Math.abs((vy - prevVy) / dt));
    prevVy = vy;
    peakPitch = Math.max(peakPitch, Math.abs(v.state.pitch));
    peakRoll = Math.max(peakRoll, Math.abs(v.state.roll));
    if (v.state.groundedWheels === 0) airborne++;
  }
  return {
    curbHeightM: heightM,
    speedKmh,
    peakPitchDeg: +(peakPitch * DEG).toFixed(2),
    peakRollDeg: +(peakRoll * DEG).toFixed(2),
    peakVerticalAccelG: +(peakVert / G).toFixed(2),
    airborneFrames: airborne,
    recovered: v.state.groundedWheels >= 3,
  };
}

function testDrop(RAPIER, api, dt, dropM) {
  const world = makeWorld(RAPIER, dt);
  const v = api.createVehicle(RAPIER, world, {
    position: { x: 0, y: dropM + 0.75, z: 0 },
  });
  let peakAcc = 0;
  let prevVy = 0;
  let settle = null;
  let t = 0;
  let roll = 0;
  while (t < 5) {
    v.setInput({ throttle: 0, brake: 1 });
    v.step(dt);
    world.step();
    t += dt;
    const vy = v.body.linvel().y;
    peakAcc = Math.max(peakAcc, Math.abs((vy - prevVy) / dt));
    prevVy = vy;
    if (t > 1.5) roll = Math.max(roll, Math.abs(v.state.roll));
    if (settle === null && t > 0.3 && Math.abs(vy) < 0.05) settle = t;
  }
  return {
    dropHeightM: dropM,
    settleTimeS: settle === null ? null : +settle.toFixed(2),
    peakVerticalAccelG: +(peakAcc / G).toFixed(2),
    bodyRollDeg: +(roll * DEG).toFixed(2),
    grounded: v.state.groundedWheels,
  };
}

function testPerf(RAPIER, api, dt) {
  const world = makeWorld(RAPIER, dt);
  const v = spawn(RAPIER, api, world, dt);
  const n = 600;
  const t0 = now();
  for (let i = 0; i < n; i++) {
    v.setInput({ throttle: 0.5, steer: 0.1 });
    v.step(dt);
    world.step();
  }
  const ms = now() - t0;
  return {
    steps: n,
    totalMs: +ms.toFixed(1),
    msPerStep: +(ms / n).toFixed(3),
    stepsPerSecond: Math.round(1000 / (ms / n)),
  };
}

/* ------------------------------------------------------------------ */

/**
 * Run every scenario for one handling profile.
 * @param RAPIER the Rapier namespace (already init()ed)
 * @param api    { createVehicle, PROFILES }
 */
export function runBench(RAPIER, api, options = {}) {
  const dt = options.dt || 1 / 60;
  const profileName = options.profile || "taxi";
  const profile = api.PROFILES[profileName];
  if (!profile) throw new Error("unknown profile: " + profileName);
  const opts = { profile };
  const apiWithProfile = {
    createVehicle: (R, world, o = {}) =>
      api.createVehicle(R, world, { ...o, profile: o.profile || profile }),
    PROFILES: api.PROFILES,
  };
  const r = (fn, ...args) => fn(RAPIER, apiWithProfile, dt, ...args);
  return {
    engine: {
      rapier: RAPIER.version ? RAPIER.version() : "unknown",
      dt,
      profile: profileName,
      userAgent:
        typeof navigator !== "undefined" && navigator.userAgent
          ? navigator.userAgent
          : "node",
    },
    profile,
    rest: r(testRest),
    accel: r(testAccel),
    brake: r(testBrake),
    corner60: r(testCornerSweep, 60),
    corner100: r(testCornerSweep, 100),
    stepSteer: r(testStepSteer, 100, 0.25),
    stability: r(testStability),
    handbrake: r(testHandbrake),
    bump: r(testBump, 0.08, 40),
    drop: r(testDrop, 0.25),
    perf: r(testPerf),
  };
}

/** the same results as plain text lines, for a console or a <pre> */
export function formatBench(r) {
  const f = (x, n = 1) => (x === null || x === undefined ? "n/a" : Number(x).toFixed(n));
  const out = [];
  out.push("=== Cairo Taxi 4.0 — vehicle physics bench ===");
  out.push(
    `Rapier ${r.engine.rapier} · profile ${r.engine.profile} · fixed dt ${r.engine.dt.toFixed(4)} s`
  );
  out.push("");
  out.push("rest");
  out.push(
    `  mass ${r.rest.massKg} kg · load ${r.rest.totalLoadN} N (weight ${r.rest.weightN} N)`
  );
  out.push(
    `  ride height ${r.rest.rideHeightM} m · compression ${r.rest.wheelCompressionM.join(" / ")} m · grounded ${r.rest.grounded}`
  );
  out.push(
    `  wheel load ${r.rest.wheelLoadN.join(" / ")} N · residual ${r.rest.residualSpeedMs} m/s · yaw ${r.rest.residualYawRateDegS}°/s`
  );
  out.push("");
  out.push("acceleration (full throttle, flat ground)");
  out.push(
    `  0-60 km/h ${r.accel.zeroTo60KmhS} s · 0-100 km/h ${r.accel.zeroTo100KmhS} s · ${r.accel.distanceTo100M} m`
  );
  out.push(`  top speed ${r.accel.topSpeedKmh} km/h (settled at ${r.accel.topSpeedAtS} s)`);
  out.push("");
  out.push("braking");
  out.push(
    `  from ${r.brake.fromKmh} km/h · ${r.brake.brakingDistanceM} m in ${r.brake.brakingTimeS} s`
  );
  out.push(`  peak ${r.brake.peakDecelG} g · mean ${r.brake.meanDecelG} g`);
  out.push("");
  for (const c of [r.corner60, r.corner100]) {
    out.push(
      `cornering sweep at ${c.speedKmh} km/h (understeer ${f(c.understeerGradientDegPerG)}°/g · max ${c.maxLateralG} g · max roll ${c.maxRollDeg}°)`
    );
    for (const row of c.rows) {
      out.push(
        `  in ${String(row.steerInput).padEnd(4)} → wheel ${String(row.steerAngleDeg).padStart(4)}° · ${String(row.lateralG).padStart(4)} g · yaw ${String(row.yawRateDegS).padStart(5)}°/s · R ${String(row.radiusM).padStart(6)} m · roll ${String(row.rollDeg).padStart(5)}° · drift ${String(row.driftDeg).padStart(5)}° · ${row.speedKmh} km/h`
      );
    }
    out.push("");
  }
  out.push(`step steer at ${r.stepSteer.speedKmh} km/h, input ${r.stepSteer.steerInput}`);
  out.push(
    `  steady yaw ${r.stepSteer.steadyYawRateDegS}°/s · peak ${r.stepSteer.peakYawRateDegS}°/s · overshoot ${r.stepSteer.overshootPct}% · 90% rise ${r.stepSteer.riseTime90S} s · peak roll ${r.stepSteer.peakRollDeg}°`
  );
  out.push("");
  out.push("stability (side shove at 100 km/h)");
  out.push(
    `  impulse ${r.stability.shoveImpulseNs} N·s · peak roll ${r.stability.peakRollDeg}° · peak lateral ${r.stability.peakLateralSpeedMs} m/s · settle ${r.stability.settleTimeS} s`
  );
  out.push("");
  out.push("handbrake (60 km/h, steer 0.55)");
  out.push(
    `  peak drift ${r.handbrake.peakDriftAngleDeg}° · peak yaw ${r.handbrake.peakYawRateDegS}°/s · roll ${r.handbrake.peakRollDeg}° · exit ${r.handbrake.exitSpeedKmh} km/h`
  );
  out.push("");
  out.push("bump / curb");
  out.push(
    `  ${r.bump.curbHeightM} m curb at ${r.bump.speedKmh} km/h: pitch ${r.bump.peakPitchDeg}° · roll ${r.bump.peakRollDeg}° · vertical ${r.bump.peakVerticalAccelG} g · airborne ${r.bump.airborneFrames} frames · recovered ${r.bump.recovered}`
  );
  out.push("");
  out.push("drop test");
  out.push(
    `  ${r.drop.dropHeightM} m drop: settle ${r.drop.settleTimeS} s · vertical ${r.drop.peakVerticalAccelG} g · roll ${r.drop.bodyRollDeg}° · grounded ${r.drop.grounded}`
  );
  out.push("");
  out.push("cost");
  out.push(
    `  ${r.perf.msPerStep} ms/step (physics only) → ${r.perf.stepsPerSecond} steps/s`
  );
  return out.join("\n");
}
