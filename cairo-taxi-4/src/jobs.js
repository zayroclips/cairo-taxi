// باص المهام: أنواع (مشوار / بعدّاد وقت / توصيل / وقفات) + عداد أجرة + بقشيش + محفظة
// التصميم منقول من 3.1.0 (modules/missions.js) ومكتوب من جديد على محرك 4.0
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { STREETS } from './city.js';

const KEY = 'cairo-taxi4.wallet.v1';
const NAMES = ['باسم', 'هدى', 'عم صابر', 'سلمى', 'محمود', 'نادية', 'كريم', 'فاطمة', 'مصطفى', 'ياسمين'];
const PLACES = ['وسط البلد', 'ميدان التحرير', 'باب اللوق', 'الموسكي', 'شارع شريف', 'طلعت حرب', 'جاردن سيتي', 'شبرا'];
const KINDS = ['ride', 'timed', 'delivery', 'multi'];

const readMoney = () => { try { return Math.max(0, parseInt(localStorage.getItem(KEY) || '0', 10) || 0); } catch (e) { return 0; } };
const writeMoney = (v) => { try { localStorage.setItem(KEY, String(v)); } catch (e) {} };

function spotOnStreet(near, minD, maxD) {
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
    state: 'idle',            // idle | pickup | drop | done
    kind: 'ride',
    pick: null, legs: [], leg: 0,
    name: NAMES[0], place: PLACES[0],
    meters: 0, fare: 0, limit: 0, t0: 0, wait: 0,
    paid: 0, trips: 0, failed: false
  };

  // ---------- ماركر ----------
  const ring = MeshBuilder.CreateTorus('jobRing', { diameter: 5.2, thickness: 0.42, tessellation: 24 }, scene);
  const ringMat = new StandardMaterial('jobRingMat', scene);
  ringMat.emissiveColor = new Color3(1, 0.78, 0.15); ringMat.diffuseColor = new Color3(0, 0, 0);
  ringMat.disableLighting = true; ring.material = ringMat; ring.isPickable = false;
  const pin = MeshBuilder.CreateBox('jobPin', { width: 0.7, height: 2.4, depth: 0.7 }, scene);
  const pinMat = new StandardMaterial('jobPinMat', scene);
  pinMat.emissiveColor = new Color3(1, 0.78, 0.15); pinMat.diffuseColor = new Color3(0, 0, 0);
  pinMat.disableLighting = true; pin.material = pinMat; pin.isPickable = false;

  // ---------- الراكب / الشحنة ----------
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
  const dist = (t) => { const p = pos(); return Math.hypot(t.x - p.x, t.z - p.z); };
  const say = (text) => { if (hud.setJob) hud.setJob(text); };

  function markAt(p, green) {
    ring.position.set(p.x, 0.06, p.z);
    pin.position.set(p.x, 1.4, p.z);
    const c = green ? new Color3(0.25, 1, 0.45) : new Color3(1, 0.78, 0.15);
    ringMat.emissiveColor = c; pinMat.emissiveColor = c;
    ring.setEnabled(true); pin.setEnabled(true);
  }

  function newJob(first) {
    const p = pos();
    const kind = first ? 'ride' : KINDS[(Math.random() * KINDS.length) | 0];
    J.kind = kind;
    J.name = NAMES[(Math.random() * NAMES.length) | 0];
    J.place = PLACES[(Math.random() * PLACES.length) | 0];
    J.state = 'pickup'; J.meters = 0; J.fare = 0; J.wait = 0; J.leg = 0; J.failed = false;
    J.pick = test ? { x: p.x + 2, z: p.z + 2, s: STREETS[0] } : spotOnStreet(p, 70, 190);
    // وقفات المشوار
    const n = kind === 'multi' ? 2 : 1;
    J.legs = [];
    let from = J.pick;
    for (let i = 0; i < n; i++) {
      const s = test ? { x: p.x + 2, z: p.z + 2 } : spotOnStreet(from, 90, 240);
      J.legs.push({ x: s.x, z: s.z, place: PLACES[(Math.random() * PLACES.length) | 0] });
      from = s;
    }
    if (kind === 'delivery') { body.setEnabled(false); head.setEnabled(false); }
    else { body.setEnabled(true); head.setEnabled(true); }
    body.position.set(J.pick.x + 0.9, 0.62, J.pick.z);
    head.position.set(J.pick.x + 0.9, 1.45, J.pick.z);
    markAt(J.pick, false);
    const label = kind === 'delivery' ? 'شحنة مستنياك' : 'راكب مستنيك';
    say(label + ' في ' + J.pick.s.ar + ' · ' + Math.round(dist(J.pick)) + ' م');
  }

  function board() {
    J.state = 'drop'; J.leg = 0;
    body.setEnabled(false); head.setEnabled(false);
    const d0 = J.legs[0];
    markAt(d0, true);
    J.t0 = performance.now();
    // الوقت المسموح: مسافة الطريق على 8.5 م/ث + سماحية
    let total = 0; let from = J.pick;
    for (const l of J.legs) { total += Math.hypot(l.x - from.x, l.z - from.z); from = l; }
    J.limit = Math.round(total / 8.5 + 20 + 12 * (J.legs.length - 1));
    const t = { ride: '', timed: ' · بعدّاد', delivery: ' · شحنة', multi: ' · ' + J.legs.length + ' وقفات' }[J.kind];
    say((J.kind === 'delivery' ? 'وصّل الشحنة' : J.name + ' ركب') + ' — ' + d0.place + t);
  }

  function finish() {
    const base = Math.round(6 + J.meters * 0.32);
    const secs = (performance.now() - J.t0) / 1000;
    const inTime = secs <= J.limit;
    let mult = 1;
    if (J.kind === 'timed') mult = inTime ? 1.5 : 0.6;
    else if (J.kind === 'delivery') mult = 1.4;
    else if (J.kind === 'multi') mult = inTime ? 1.7 : 1.1;
    const fare = Math.round(base * mult);
    const tip = inTime ? Math.round(fare * 0.25) : 0;
    const total = fare + tip;
    money += total; writeMoney(money); J.trips++; J.paid = total;
    if (hud.setCash) hud.setCash(money);
    const why = inTime ? '' : ' (فات الوقت)';
    say('وصلنا' + why + ' · أجرة ' + fare + ' ج.م' + (tip ? ' + بقشيش ' + tip : '') + ' = ' + total + ' ج.م');
    J.state = 'done'; J.wait = 2.6;
    ring.setEnabled(false); pin.setEnabled(false);
  }

  function update(dt) {
    if (!J.pick) { newJob(true); return; }
    pin.rotation.y += dt * 1.6;
    const stop = taxi.speed === undefined ? 0 : Math.abs(taxi.speed) < 1.4;
    if (J.state === 'pickup') {
      const d = dist(J.pick);
      if (d < 4.6 && stop) board();
      else say((J.kind === 'delivery' ? 'شحنة مستنياك في ' : 'راكب مستنيك في ') + J.pick.s.ar + ' · ' + Math.round(d) + ' م');
    } else if (J.state === 'drop') {
      J.meters += Math.abs(taxi.speed) * dt;
      J.fare = Math.round(6 + J.meters * 0.32);
      const leg = J.legs[J.leg];
      const d = dist(leg);
      const left = Math.max(0, Math.round(J.limit - (performance.now() - J.t0) / 1000));
      if (d < 4.6 && stop) {
        if (J.leg < J.legs.length - 1) {
          J.leg++; markAt(J.legs[J.leg], true);
          say('وقفة ' + (J.leg + 1) + '/' + J.legs.length + ' — ' + J.legs[J.leg].place);
        } else finish();
      } else {
        say('ودّي ' + (J.kind === 'delivery' ? 'الشحنة' : J.name) + ' ' + leg.place +
            ' · ' + Math.round(d) + ' م · ' + left + ' ث · العداد ' + J.fare + ' ج.م');
      }
    } else if (J.state === 'done') {
      J.wait -= dt;
      if (J.wait <= 0) newJob(false);
    }
  }

  if (hud.setCash) hud.setCash(money);

  return {
    update,
    money: () => money,
    state: () => ({ state: J.state, kind: J.kind, fare: J.fare, meters: Math.round(J.meters), paid: J.paid, trips: J.trips, money, legs: J.legs.length, leg: J.leg }),
    ring, pin
  };
}
