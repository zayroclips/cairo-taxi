/**
 * Cairo Taxi 4.0 — vehicle physics
 *
 * Raycast-wheel vehicle on Rapier. The visual model is separate: this module only
 * owns the rigid body and reports where the wheels should be drawn.
 *
 * Renderer-agnostic: needs RAPIER and a Rapier World, nothing else.
 *
 * Model per wheel:
 *   - ray down the suspension axis from the mount point
 *   - spring + damper along the suspension axis (force clamped to >= 0)
 *   - tire forces at the contact point: longitudinal (engine / brake / rolling),
 *     lateral (cornering stiffness), combined through a friction circle
 *   - handbrake drops rear lateral grip and adds rear braking
 *
 * Steering is speed sensitive: the maximum steer angle shrinks as speed rises.
 */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** rotate vector v by quaternion q */
function rot(q, v) {
  const { x, y, z, w } = q;
  const ix = w * v.x + y * v.z - z * v.y;
  const iy = w * v.y + z * v.x - x * v.z;
  const iz = w * v.z + x * v.y - y * v.x;
  const iw = -x * v.x - y * v.y - z * v.z;
  return {
    x: ix * w + iw * -x + iy * -z - iz * -y,
    y: iy * w + iw * -y + iz * -x - ix * -z,
    z: iz * w + iw * -z + ix * -y - iy * -x,
  };
}

const cross = (a, b) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a) => Math.sqrt(dot(a, a));
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const mul = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });

/**
 * Handling profiles. Numbers are for a ~1.6L sedan taxi: 1250 kg, front engine,
 * rear-wheel drive feel is not required by the game, so the drive torque is split
 * front/rear through `driveBias`.
 */
export const PROFILES = {
  taxi: {
    mass: 1250,

    // chassis box (half extents) and where the body origin sits inside it
    chassis: { hx: 0.85, hy: 0.30, hz: 2.15, density: 285 },

    wheel: {
      radius: 0.33,
      width: 0.22,
      // mount points in chassis space (x, y up, z forward). In a Y-up
      // right-handed frame with forward = +z, +x points to the car's LEFT.
      mounts: [
        { x: 0.76, y: -0.02, z: 1.36 }, // front, car's left
        { x: -0.76, y: -0.02, z: 1.36 }, // front, car's right
        { x: 0.76, y: -0.02, z: -1.32 }, // rear, car's left
        { x: -0.76, y: -0.02, z: -1.32 }, // rear, car's right
      ],
      restLength: 0.30,
      travel: 0.22,
      stiffness: 34000, // N/m per wheel
      damping: 3600, // N/(m/s) per wheel
      maxForce: 60000,
      // cornering stiffness, N per m/s of lateral slip
      lateralStiffnessFront: 26000,
      lateralStiffnessRear: 30000,
      // friction coefficients
      muFront: 1.25,
      muRear: 1.32,
      muHandbrake: 0.55,
      lateralStiffnessHandbrake: 9000,
      // tire relaxation time: how fast lateral force builds (s). Stabilises the
      // contact-patch force at 60-120 Hz steps without changing steady state.
      latRelax: 0.06,
      // how much of the engine force each axle gets
      driveBias: [0.35, 0.35, 0.15, 0.15],
      brakeBias: [0.32, 0.32, 0.18, 0.18],
      handbrakeBias: [0, 0, 0.5, 0.5],
      // anti-roll: N per metre of left/right compression difference
      antiRollFront: 26000,
      antiRollRear: 18000,
    },

    engine: {
      maxForce: 6800, // N at the contact patch, total
      powerLimitW: 60000, // caps force as speed rises (~184 km/h terminal)
      reverseForce: 2600,
      brakeForce: 15000, // service brake, total
    },

    steering: {
      maxAngle: 0.52, // rad at standstill
      speedFalloff: 0.055, // maxAngle / (1 + speed * falloff)
      rate: 5.5, // rad/s at the steering wheel input
      returnRate: 7.0,
    },

    aero: { cd: 0.34, area: 2.2, rho: 1.2 },
    rollingResistance: 0.014,
    linearDamping: 0.0,
    angularDamping: 0.35,
  },

  /**
   * A loaded Cairo microbus: heavier, taller, softer, less grip, slower steering.
   * Same controller, different numbers — this is what "different handling
   * profiles per vehicle class" means here.
   */
  microbus: {
    mass: 2000,
    chassis: { hx: 0.95, hy: 0.42, hz: 2.65, density: 236 },
    wheel: {
      radius: 0.36,
      width: 0.24,
      mounts: [
        { x: 0.86, y: -0.02, z: 1.75 },
        { x: -0.86, y: -0.02, z: 1.75 },
        { x: 0.86, y: -0.02, z: -1.70 },
        { x: -0.86, y: -0.02, z: -1.70 },
      ],
      restLength: 0.34,
      travel: 0.26,
      stiffness: 42000,
      damping: 4600,
      maxForce: 80000,
      lateralStiffnessFront: 30000,
      lateralStiffnessRear: 34000,
      muFront: 1.05,
      muRear: 1.1,
      muHandbrake: 0.5,
      lateralStiffnessHandbrake: 9000,
      latRelax: 0.07,
      driveBias: [0.15, 0.15, 0.35, 0.35],
      brakeBias: [0.32, 0.32, 0.18, 0.18],
      handbrakeBias: [0, 0, 0.5, 0.5],
      antiRollFront: 30000,
      antiRollRear: 24000,
    },
    engine: {
      maxForce: 7000,
      powerLimitW: 68000,
      reverseForce: 2600,
      brakeForce: 18000,
    },
    steering: {
      maxAngle: 0.48,
      speedFalloff: 0.06,
      rate: 4.5,
      returnRate: 6.0,
    },
    aero: { cd: 0.38, area: 3.0, rho: 1.2 },
    rollingResistance: 0.016,
    linearDamping: 0.0,
    angularDamping: 0.4,
  },
};

export function createVehicle(RAPIER, world, options = {}) {
  const profile = options.profile || PROFILES.taxi;
  const P = JSON.parse(JSON.stringify(profile));
  if (options.overrides) deepMerge(P, options.overrides);

  const start = options.position || { x: 0, y: 1.2, z: 0 };
  const startYaw = options.yaw || 0;

  const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(start.x, start.y, start.z)
    .setRotation({
      x: 0,
      y: Math.sin(startYaw / 2),
      z: 0,
      w: Math.cos(startYaw / 2),
    })
    .setLinearDamping(P.linearDamping)
    .setAngularDamping(P.angularDamping)
    .setCcdEnabled(true)
    .setCanSleep(false);

  const body = world.createRigidBody(bodyDesc);
  const colliderDesc = RAPIER.ColliderDesc.cuboid(
    P.chassis.hx,
    P.chassis.hy,
    P.chassis.hz
  )
    .setDensity(P.chassis.density)
    .setFriction(0.25)
    .setRestitution(0.05);
  const collider = world.createCollider(colliderDesc, body);

  const wheels = P.wheel.mounts.map((m, i) => ({
    index: i,
    mount: m,
    front: i < 2,
    steer: 0,
    spin: 0,
    suspensionLength: P.wheel.restLength,
    compression: 0,
    normalForce: 0,
    grounded: false,
    contact: { x: 0, y: 0, z: 0 },
    slipAngle: 0,
    slipRatio: 0,
    fLatSmooth: 0,
  }));

  const input = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
  let steerAngle = 0;
  const state = {
    speed: 0,
    speedKmh: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    yawRate: 0,
    driftAngle: 0,
    groundedWheels: 0,
    roll: 0,
    pitch: 0,
  };

  function setInput(next) {
    if (!next) return;
    if (next.throttle !== undefined) input.throttle = clamp(+next.throttle, -1, 1);
    if (next.brake !== undefined) input.brake = clamp(+next.brake, 0, 1);
    if (next.steer !== undefined) input.steer = clamp(+next.steer, -1, 1);
    if (next.handbrake !== undefined) input.handbrake = clamp(+next.handbrake, 0, 1);
  }

  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  const up = { x: 0, y: 1, z: 0 };

  const skip = options.debugSkip || {};

  function step(dt) {
    // Rapier keeps added forces until they are reset: without this the forces
    // accumulate every frame and the car launches itself.
    body.resetForces(true);
    body.resetTorques(true);

    const pos = body.translation();
    const q = body.rotation();
    const lv = body.linvel();
    const av = body.angvel();

    const worldUp = rot(q, up);
    const forward = rot(q, { x: 0, y: 0, z: 1 });
    // +x is the car's left (see the mount comment above); `lat` is the lateral
    // basis used for tire forces, so a positive steer turns the car left.
    const lat = rot(q, { x: 1, y: 0, z: 0 });
    const speed = len(lv);

    // ---- steering: speed sensitive, rate limited ----
    const maxAngle = P.steering.maxAngle / (1 + speed * P.steering.speedFalloff);
    const target = input.steer * maxAngle;
    const rate = (input.steer === 0 ? P.steering.returnRate : P.steering.rate) * dt;
    steerAngle += clamp(target - steerAngle, -rate, rate);

    // ---- per wheel ----
    const F = P.wheel;
    const engineForceMax = Math.min(
      P.engine.maxForce,
      speed > 0.5 ? P.engine.powerLimitW / speed : P.engine.maxForce
    );

    let grounded = 0;
    const comps = [0, 0, 0, 0];

    for (const w of wheels) {
      w.steer = w.front ? steerAngle : 0;
      const mountWorld = add(pos, rot(q, w.mount));
      const down = mul(worldUp, -1);

      ray.origin = mountWorld;
      ray.dir = down;
      const maxToi = F.restLength + F.travel + F.radius;
      const hit = world.castRay(
        ray,
        maxToi,
        true,
        undefined,
        undefined,
        collider,
        body
      );

      if (!hit) {
        w.grounded = false;
        w.normalForce = 0;
        w.compression = 0;
        w.suspensionLength = F.restLength + F.travel;
        w.contact = add(mountWorld, mul(down, maxToi));
        continue;
      }

      grounded++;
      const toi = hit.timeOfImpact !== undefined ? hit.timeOfImpact : hit.toi;
      w.grounded = true;
      w.suspensionLength = clamp(toi - F.radius, 0, F.restLength + F.travel);
      const compression = F.restLength - w.suspensionLength;
      w.compression = compression;
      comps[w.index] = compression;
      w.contact = add(mountWorld, mul(down, toi));

      const r = sub(w.contact, pos);
      const pointVel = add(lv, cross(av, r));
      const vDown = dot(pointVel, down);

      // vDown > 0 means the contact point is moving down the suspension axis,
      // i.e. the spring is compressing: the damper must push back up.
      let springForce = F.stiffness * compression + F.damping * vDown;
      springForce = clamp(springForce, 0, F.maxForce);
      w.normalForce = springForce;

      // Suspension pushes the chassis up at the strut mount. Applying it at the
      // ground-level contact patch adds a roll lever that slowly pumps the body.
      body.addForceAtPoint(mul(worldUp, springForce), mountWorld, true);
      w.mountWorld = mountWorld;

      // ---- tire basis ----
      let fwd = forward;
      let rgt = lat;
      if (w.front && Math.abs(w.steer) > 1e-6) {
        const c = Math.cos(w.steer);
        const s = Math.sin(w.steer);
        fwd = add(mul(forward, c), mul(lat, s));
        rgt = add(mul(lat, c), mul(forward, -s));
      }

      const vLong = dot(pointVel, fwd);
      const vLat = dot(pointVel, rgt);
      w.slipAngle = Math.atan2(vLat, Math.max(1, Math.abs(vLong)));

      const handbrakeHere = input.handbrake * F.handbrakeBias[w.index];
      const mu =
        handbrakeHere > 0.01
          ? F.muHandbrake
          : w.front
          ? F.muFront
          : F.muRear;
      const latK =
        handbrakeHere > 0.01
          ? F.lateralStiffnessHandbrake
          : w.front
          ? F.lateralStiffnessFront
          : F.lateralStiffnessRear;

      // longitudinal demand
      let fLong = 0;
      const drive = input.throttle * engineForceMax * F.driveBias[w.index];
      if (drive !== 0) fLong += drive;
      const brake =
        input.brake * P.engine.brakeForce * F.brakeBias[w.index] +
        handbrakeHere * P.engine.brakeForce;
      if (brake > 0 && Math.abs(vLong) > 0.05) {
        fLong -= Math.sign(vLong) * brake;
      }
      // rolling resistance
      fLong -= Math.sign(vLong) * P.rollingResistance * springForce;

      // Lateral demand with tire relaxation. A pure -vLat*K force applied at the
      // contact patch is a stiff spring on the roll axis (the contact sits 0.56 m
      // below the centre of mass) and it oscillates frame-to-frame at 1/60-1/120.
      // Real tires build lateral force over a relaxation length, so lag it.
      const latTarget = -vLat * latK;
      const relax = F.latRelax > 0 ? clamp(dt / F.latRelax, 0, 1) : 1;
      w.fLatSmooth += (latTarget - w.fLatSmooth) * relax;
      let fLat = w.fLatSmooth;

      // friction circle
      const maxGrip = mu * springForce;
      const mag = Math.sqrt(fLong * fLong + fLat * fLat);
      if (mag > maxGrip && mag > 1e-6) {
        const k = maxGrip / mag;
        fLong *= k;
        fLat *= k;
      }
      w.fLong = fLong;
      w.fLat = fLat;
      w.gripLimit = maxGrip;
      w.vLong = vLong;
      w.vLat = vLat;
      w.slipRatio =
        Math.abs(vLong) > 0.1 ? (fLong / Math.max(1, maxGrip)) : 0;

      if (!skip.tires) {
        body.addForceAtPoint(
          add(mul(fwd, fLong), mul(rgt, fLat)),
          w.contact,
          true
        );
      }

      // visual spin
      w.spin += (vLong / F.radius) * dt;
    }

    // ---- anti-roll bars ----
    if (!skip.antiRoll) {
      applyAntiRoll(0, 1, P.wheel.antiRollFront, worldUp, comps);
      applyAntiRoll(2, 3, P.wheel.antiRollRear, worldUp, comps);
    }

    // ---- aero drag ----
    if (speed > 0.01 && !skip.drag) {
      const dragMag =
        0.5 * P.aero.rho * P.aero.cd * P.aero.area * speed * speed;
      body.addForce(mul(mul(lv, 1 / speed), -dragMag), true);
    }

    // ---- state for readouts ----
    const vForward = dot(lv, forward);
    const vLateral = dot(lv, lat);
    state.speed = speed;
    state.speedKmh = speed * 3.6;
    state.forwardSpeed = vForward;
    state.lateralSpeed = vLateral;
    state.yawRate = dot(av, worldUp);
    state.driftAngle =
      speed > 1 ? Math.atan2(vLateral, Math.abs(vForward)) : 0;
    state.groundedWheels = grounded;
    // Body attitude against the world vertical. The old atan2(dot(up,right), ...)
    // form is identically zero for a pure roll or pitch: both vectors stay
    // perpendicular. Project the body axes onto the world vertical instead.
    // Positive roll = the car's left side is up (it leans right).
    state.roll = Math.asin(clamp(dot(lat, up), -1, 1));
    state.pitch = Math.asin(clamp(-dot(forward, up), -1, 1));
    state.steerAngle = steerAngle;
  }

  function applyAntiRoll(i, j, stiffness, worldUp, comps) {
    if (!stiffness) return;
    const a = wheels[i];
    const b = wheels[j];
    if (!a.grounded || !b.grounded) return;
    const diff = comps[i] - comps[j];
    if (Math.abs(diff) < 1e-5) return;
    // the more compressed side gets pushed up, the other side down
    const f = stiffness * diff;
    body.addForceAtPoint(mul(worldUp, f), a.mountWorld, true);
    body.addForceAtPoint(mul(worldUp, -f), b.mountWorld, true);
  }

  /**
   * Copy the chassis transform onto a renderer node.
   *
   * Works with three.js (`.position` + `.quaternion`) and Babylon
   * (`.position` + `.rotationQuaternion`). Babylon only respects
   * `rotationQuaternion` once the node owns one, so do this at setup:
   *   node.rotationQuaternion = new BABYLON.Quaternion();
   */
  function syncVisual(target) {
    const t = body.translation();
    const q = body.rotation();
    writeVec(target.position, t.x, t.y, t.z);
    const rot = target.quaternion || target.rotationQuaternion;
    if (rot) writeVec(rot, q.x, q.y, q.z, q.w);
    else if (typeof target.setRotationQuaternion === "function") {
      target.setRotationQuaternion(q.x, q.y, q.z, q.w);
    }
  }

  function writeVec(v, x, y, z, w) {
    if (!v) return;
    if (typeof v.x === "number") {
      v.x = x;
      v.y = y;
      v.z = z;
      if (w !== undefined) v.w = w;
    } else if (typeof v.set === "function") {
      if (w === undefined) v.set(x, y, z);
      else v.set(x, y, z, w);
    }
  }

  /** world-space wheel transforms for the renderer */
  function wheelTransforms() {
    const pos = body.translation();
    const q = body.rotation();
    const worldUp = rot(q, up);
    return wheels.map((w) => {
      const mountWorld = add(pos, rot(q, w.mount));
      const center = add(mountWorld, mul(worldUp, -(w.suspensionLength)));
      const fwd = rot(q, { x: 0, y: 0, z: 1 });
      const rgt = rot(q, { x: 1, y: 0, z: 0 });
      const c = Math.cos(w.steer);
      const s = Math.sin(w.steer);
      const steerFwd = w.front
        ? add(mul(fwd, c), mul(rgt, s))
        : fwd;
      return {
        index: w.index,
        position: center,
        steer: w.steer,
        spin: w.spin,
        forward: steerFwd,
        grounded: w.grounded,
        compression: w.compression,
        normalForce: w.normalForce,
      };
    });
  }

  function reset(position, yaw = 0) {
    body.setTranslation(position || { x: 0, y: 1.2, z: 0 }, true);
    body.setRotation(
      { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) },
      true
    );
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    steerAngle = 0;
  }

  function teleport(position, yaw = 0, speed = 0) {
    reset(position, yaw);
    const q = body.rotation();
    const fwd = rot(q, { x: 0, y: 0, z: 1 });
    body.setLinvel(mul(fwd, speed), true);
  }

  return {
    body,
    collider,
    wheels,
    profile: P,
    setInput,
    step,
    syncVisual,
    wheelTransforms,
    reset,
    teleport,
    state,
    input,
    get steerAngle() {
      return steerAngle;
    },
  };
}

function deepMerge(target, src) {
  for (const k of Object.keys(src)) {
    if (
      src[k] &&
      typeof src[k] === "object" &&
      !Array.isArray(src[k]) &&
      target[k] &&
      typeof target[k] === "object"
    ) {
      deepMerge(target[k], src[k]);
    } else target[k] = src[k];
  }
  return target;
}
