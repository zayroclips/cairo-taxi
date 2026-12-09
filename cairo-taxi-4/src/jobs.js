// حلقة التاكسي: راكب مستني، عداد أجرة، بقشيش، محفظة — منقولة من 3.1.0
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { STREETS } from './city.js';

const KEY = 'cairo-taxi4.wallet.v1';
const NAMES = ['باسم', 'هدى', 'عم صابر', 'سلمى', 'محمود', 'نادية', 'كريم', 'فاطمة', 'مصطفى', 'ياسمين'];
const PLACES = ['وسط البلد', 'ميدان التحرير', 'باب اللوق', 'الموسكي', 'شارع شريف', 'طلعت حرب', 'جاردن سيتي', 'شبرا'];

const readMoney = () => { try { return Math.max(0, parseInt(localStorage.getItem(KEY) || '0', 10) || 0); } catch (e) { return 0; } };
const writeMoney = (v) => { try { localStorage.setItem(KEY, String(v)); } catch (e) {} };

function spotOnStreet(near, minD, maxD) {
  // نقطة على محور شارع، بعيدة عن العربية مسافة معقولة
  for (let i = 0; i < 40; i++) {
    const s = STREETS[(Math.random() * STREETS.length) | 0];
    const t = s.from + Math.random() * (s.to - s.from);
    const off = (Math.random() - 0.5) * (s.w * 0.5);
    const p = s.axis === 'z' ? { x: s.c + off, z: t } : { x: t, z: s.c + off };
    const d = near ? Math.hypot(p.x - near.x, p.z - near.z) : 0;
    if (!near || (d >= minD && d <= maxD)) return { x: p.x, z: p.z, s };
  }
  const s = STREETS[0];
  return { x: s.c, z: s.from + (s.to - s.from) * 0.7, s };
}

export function createJobs(scene, taxi, hud) {
  const test = (() => { try { return new URLSearchParams(location.search).has('jobtest'); } catch (e) { return false; } })();
  let money = readMoney();
  const J = {
    state: 'pickup',          // pickup | drop | done
    pick: null, dest: null,
    name: NAMES[0], place: PLACES[0],
    meters: 0, fare: 0, par: 0, t0: 0, wait: 0,
    paid: 0, trips: 0
  };

  // ---------- ماركر على الأرض + دبوس ----------
  const ring = MeshBuilder.CreateTorus('jobRing', { diameter: 5.2, thickness: 0.42, tessellation: 24 }, scene);
  const ringMat = new StandardMaterial('jobRingMat', scene);
  ringMat.emissiveColor = new Color3(1, 0.78, 0.15); ringMat.diffuseColor = new Color3(0, 0, 0);
  ringMat.disableLighting = true; ring.material = ringMat; ring.isPickable = false;
  const pin = MeshBuilder.CreateBox('jobPin', { width: 0.7, height: 2.4, depth: 0.7 }, scene);
  const pinMat = new StandardMaterial('jobPinMat', scene);
  pinMat.emissiveColor = new Color3(1, 0.78, 0.15); pinMat.diffuseColor = new Color3(0, 0, 0);
  pinMat.disableLighting = true; pin.material = pinMat; pin.isPickable = false;

  // ---------- الراكب ----------
  const body = MeshBuilder.CreateBox('paxBody', { width: 0.55, height: 1.15, depth: 0.34 }, scene);
  const bodyMat = new StandardMaterial('paxMat', scene);
  bodyMat.diffuseColor = new Color3(0.25, 0.35, 0.6); body.material = bodyMat; body.isPickable = false;
  const head = MeshBuilder.CreateSphere('paxHead', { diameter: 0.4, segments: 8 }, scene);
  const headMat = new StandardMaterial('paxHeadMat', scene);
  headMat.diffuseColor = new Color3(0.72, 0.55, 0.42); head.material = headMat; head.isPickable = false;
  const pax = [body, head];

  const fwdOf = () => {
    const q = taxi.root.rotationQuaternion || Quaternion.Identity();
    return new Vector3(0, 0, 1).rotateByQuaternionToRef(q, new Vector3());
  };
  const pos = () => taxi.root.position;

  function newJob(first) {
    const p = pos();
    let pick;
    if (first && test) {
      const f = fwdOf();
      pick = { x: p.x + 2, z: p.z + 2, s: STREETS[0] };
    } else {
      pick = spotOnStreet(p, 70, 190);
    }
    J.pick = pick;
    J.name = NAMES[(Math.random() * NAMES.length) | 0];
    J.place = PLACES[(Math.random() * PLACES.length) | 0];
    J.state = 'pickup'; J.meters = 0; J.fare = 0; J.wait = 0;
    ring.position.set(pick.x, 0.06, pick.z);
    pin.position.set(pick.x, 1.4, pick.z);
    body.position.set(pick.x + 0.9, 0.62, pick.z);
    head.position.set(pick.x + 0.9, 1.45, pick.z);
    for (const m of pax) m.setEnabled(true);
    ringMat.emissiveColor = new Color3(1, 0.78, 0.15);
    pinMat.emissiveColor = new Color3(1, 0.78, 0.15);
    say('راكب مستنيك في ' + pick.s.ar + ' · ' + Math.round(dist(pick)) + ' م');
  }

  const dist = (t) => { const p = pos(); return Math.hypot(t.x - p.x, t.z - p.z); };

  function say(text) { if (hud.setJob) hud.setJob(text); }

  function board() {
    J.state = 'drop';
    if (test) {
      const p = pos();
      J.dest = { x: p.x + 2, z: p.z + 2 };
    } else {
      J.dest = spotOnStreet(J.pick, 110, 260);
    }
    for (const m of pax) m.setEnabled(false);
    ring.position.set(J.dest.x, 0.06, J.dest.z);
    pin.position.set(J.dest.x, 1.4, J.dest.z);
    ringMat.emissiveColor = new Color3(0.25, 1, 0.45);
    pinMat.emissiveColor = new Color3(0.25, 1, 0.45);
    J.t0 = performance.now();
    J.par = Math.round(dist(J.dest) / 8.5 + 25);
    say(J.name + ' ركب — ودّيه ' + J.place);
  }

  function drop() {
    const fare = Math.round(6 + J.meters * 0.32);
    const secs = (performance.now() - J.t0) / 1000;
    const tip = secs <= J.par ? Math.round(fare * 0.25) : 0;
    const total = fare + tip;
    money += total; writeMoney(money); J.trips++; J.paid = total;
    if (hud.setCash) hud.setCash(money);
    say('وصلنا · أجرة ' + fare + ' ج.م' + (tip ? ' + بقشيش ' + tip + ' ج.م' : '') + ' = ' + total);
    J.state = 'done'; J.wait = 2.4;
    ring.setEnabled(false); pin.setEnabled(false);
  }

  function update(dt) {
    if (!J.pick) { newJob(true); return; }
    const p = pos();
    pin.rotation.y += dt * 1.6;
    if (J.state === 'pickup') {
      const d = dist(J.pick);
      if (d < 4.6 && Math.abs(taxi.speed) < 1.4) board();
      else say('راكب مستنيك في ' + J.pick.s.ar + ' · ' + Math.round(d) + ' م');
    } else if (J.state === 'drop') {
      J.meters += Math.abs(taxi.speed) * dt;
      J.fare = Math.round(6 + J.meters * 0.32);
      const d = dist(J.dest);
      if (d < 4.6 && Math.abs(taxi.speed) < 1.4) drop();
      else say('ودّي ' + J.name + ' ' + J.place + ' · ' + Math.round(d) + ' م · العداد ' + J.fare + ' ج.م');
    } else if (J.state === 'done') {
      J.wait -= dt;
      if (J.wait <= 0) newJob(false);
    }
  }

  ring.setEnabled(true); pin.setEnabled(true);
  if (hud.setCash) hud.setCash(money);

  return {
    update,
    money: () => money,
    state: () => ({ state: J.state, fare: J.fare, meters: Math.round(J.meters), paid: J.paid, trips: J.trips, money }),
    ring, pin
  };
}
