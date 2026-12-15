import { humanActor } from './character-asset.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
// الراكب: موديل بشري بنسب واقعية (مش كرتون) + أنيميشن مشي وركوب ونزول.
// كله مبني بالكود — مفيش أصول خارجية ولا ملفات موديل.
// الطول ~1.78 م: رأس 1/7.5 من الطول، كتف بعرض 0.42، رجلين 0.92.
export function createPassenger(scene) {
  const SKIN = ['#c98d63', '#b87a4f', '#a86a42', '#d6a077', '#8f5a37'];
  const SHIRT = ['#d8dde3', '#2f4a6b', '#7b5c3a', '#3c5a41', '#b5b2a6', '#5a4a6b'];
  const PANTS = ['#2b3440', '#3a3f46', '#4a4038', '#232b33'];
  const HAIR = ['#1c1a18', '#2a2119', '#141414', '#3a2f24'];
  const SHOE = ['#1a1a1a', '#2c2622', '#3a3029'];

  const mats = new Map();
  const M = (hex, spec) => {
    const k = hex + ':' + (spec || 0);
    let m = mats.get(k);
    if (!m) {
      m = new StandardMaterial('paxM' + k, scene);
      m.diffuseColor = Color3.FromHexString(hex);
      m.specularColor = new Color3(spec || 0.06, spec || 0.06, spec || 0.06);
      m.specularPower = 24;
      m.backFaceCulling = false;
      mats.set(k, m);
    }
    return m;
  };

  const root = new TransformNode('paxRoot', scene);
  root.rotationQuaternion = null;
  const nodes = [];

  function node(name, x, y, z, parent) {
    const n = new TransformNode(name, scene);
    n.position.set(x || 0, y || 0, z || 0);
    n.rotationQuaternion = null;
    n.parent = parent || root;
    nodes.push(n);
    return n;
  }
  function capsule(name, radius, height, mat, parent, scaleZ) {
    const m = MeshBuilder.CreateCapsule(name, { radius, height, tessellation: 10, capSubdivisions: 3 }, scene);
    m.material = mat;
    m.isPickable = false;
    m.parent = parent || root;
    if (scaleZ) m.scaling.z = scaleZ;
    nodes.push(m);
    return m;
  }
  function sphere(name, r, mat, parent, sx, sy, sz) {
    const m = MeshBuilder.CreateSphere(name, { diameter: r * 2, segments: 12 }, scene);
    m.material = mat;
    m.isPickable = false;
    m.parent = parent || root;
    m.scaling.set(sx || 1, sy || 1, sz || 1);
    nodes.push(m);
    return m;
  }
  function box(name, w, h, d, mat, parent) {
    const m = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    m.material = mat;
    m.isPickable = false;
    m.parent = parent || root;
    nodes.push(m);
    return m;
  }

  // ---------- الهيكل ----------
  const hips = node('paxHips', 0, 0.94, 0);
  const realistic = humanActor(scene);
  realistic.root.parent=root;
  realistic.loaded.then(ok=>{if(ok)hips.setEnabled(false);});
  const pelvis = capsule('paxPelvis', 0.145, 0.34, M('#2b3440'), hips, 0.72);
  pelvis.position.y = -0.02;
  const torso = capsule('paxTorso', 0.165, 0.62, M('#d8dde3'), hips, 0.66);
  torso.position.y = 0.34;
  const chest = capsule('paxChest', 0.185, 0.34, M('#d8dde3'), hips, 0.68);
  chest.position.y = 0.56;
  const neck = capsule('paxNeck', 0.055, 0.12, M('#c98d63'), hips);
  neck.position.y = 0.76;
  const head = sphere('paxHead2', 0.108, M('#c98d63'), hips, 1, 1.16, 1.04);
  head.position.y = 0.9;
  const hair = sphere('paxHair', 0.112, M('#1c1a18'), hips, 1.02, 0.92, 1.04);
  hair.position.set(0, 0.935, -0.008);

  const armL = node('paxArmL', 0.205, 0.66, 0, hips);
  const armR = node('paxArmR', -0.205, 0.66, 0, hips);
  for (const a of [armL, armR]) {
    const upper = capsule('paxArmU', 0.052, 0.72, M('#d8dde3'), a);
    upper.position.y = -0.32;
    const hand = sphere('paxHand', 0.052, M('#c98d63'), a, 1, 1.2, 1);
    hand.position.y = -0.72;
  }

  const legL = node('paxLegL', 0.095, 0, 0, hips);
  const legR = node('paxLegR', -0.095, 0, 0, hips);
  for (const l of [legL, legR]) {
    const thigh = capsule('paxLeg', 0.078, 0.94, M('#2b3440'), l);
    thigh.position.y = -0.45;
    const shoe = box('paxShoe', 0.11, 0.075, 0.25, M('#1a1a1a'), l);
    shoe.position.set(0, -0.9, 0.045);
  }

  const S = { mode: 'idle', t: 0, phase: 0, tx: 0, tz: 0, speed: 2.6, sitDur: 0.75, sitT: 0, onArrive: null };
  let sitting = 0;

  function look(seed) {
    const n = Math.abs(Math.floor(seed || Math.random() * 1e6));
    realistic.tone(n);
    const skin = SKIN[n % SKIN.length], shirt = SHIRT[(n >> 2) % SHIRT.length];
    const pants = PANTS[(n >> 4) % PANTS.length], hairC = HAIR[(n >> 6) % HAIR.length];
    const shoeC = SHOE[(n >> 8) % SHOE.length];
    head.material = M(skin); neck.material = M(skin);
    for (const n2 of nodes) {
      if (n2.name === 'paxHand') n2.material = M(skin);
      if (n2.name === 'paxArmU') n2.material = M(shirt, 0.08);
      if (n2.name === 'paxTorso' || n2.name === 'paxChest') n2.material = M(shirt, 0.1);
      if (n2.name === 'paxLeg' || n2.name === 'paxPelvis') n2.material = M(pants, 0.05);
      if (n2.name === 'paxShoe') n2.material = M(shoeC, 0.15);
    }
    hair.material = M(hairC, 0.12);
    return { skin, shirt, pants, hair: hairC };
  }

  function show() { root.setEnabled(true); realistic.show(true); realistic.play('idle'); }
  function hide() { root.setEnabled(false); realistic.show(false); }
  function visible() { return root.isEnabled(); }
  function place(x, z, yaw) {
    root.position.set(x, 0, z);
    if (typeof yaw === 'number') root.rotation.y = yaw;
  }
  function walkTo(x, z, speed) {
    S.tx = x; S.tz = z; S.speed = speed || 2.6; S.mode = 'walk';
    realistic.play('walk', Math.min(1.9,S.speed/1.6));
  }
  // الركوب: قعدة سريعة وبعدها يختفي جوه العربية
  function sit(dur, done) {
    S.mode = 'sit'; S.sitT = 0; realistic.play('idle'); S.sitDur = dur || 0.7; S.onArrive = done || null;
  }
  function mode() { return S.mode; }

  function setPose(legSwing, armSwing, crouch, lean) {
    legL.rotation.x = legSwing; legR.rotation.x = -legSwing;
    armL.rotation.x = -armSwing; armR.rotation.x = armSwing;
    armL.rotation.z = 0.06; armR.rotation.z = -0.06;
    hips.position.y = 0.94 - crouch;
    hips.rotation.x = lean || 0;
  }

  function update(dt) {
    if (!root.isEnabled()) return;
    S.t += dt;
    if (S.mode === 'walk') {
      const dx = S.tx - root.position.x, dz = S.tz - root.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.18) { S.mode = 'idle'; realistic.play('idle'); setPose(0, 0, 0, 0); return; }
      const step = Math.min(d, S.speed * dt);
      root.position.x += (dx / d) * step;
      root.position.z += (dz / d) * step;
      // بيلف ناحية حركة جسمه (اتجاه الحركة نفسه)
      const want = Math.atan2(dx, dz);
      let e = ((want - root.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      root.rotation.y += e * Math.min(1, dt * 8);
      S.phase += dt * 9.2;
      const sw = Math.sin(S.phase);
      setPose(sw * 0.55, sw * 0.42, Math.abs(Math.cos(S.phase)) * 0.02, 0.04);
    } else if (S.mode === 'sit') {
      S.sitT += dt;
      const k = Math.min(1, S.sitT / S.sitDur);
      // قعدة: الرجلين بتتقدم والجسم بينزل — وبعدها يختفي
      realistic.root.position.y=-0.58*k;
      realistic.root.rotation.x=0.25*k;
      setPose(-1.15 * k, 0.35 * k, 0.42 * k, -0.12 * k);
      if (k >= 1) {
        S.mode = 'idle';
        setPose(0, 0, 0, 0);
        realistic.root.position.y=0; realistic.root.rotation.x=0;
        hide();
        if (S.onArrive) { const f = S.onArrive; S.onArrive = null; f(); }
      }
    } else {
      // واقف: تنفّس خفيف
      const b = Math.sin(S.t * 1.6) * 0.012;
      setPose(0, 0.03 + b, 0.012 + b * 0.4, 0);
    }
  }

  hide();
  return { root, show, hide, visible, place, walkTo, sit, mode, look, update, meshes: nodes };
}
