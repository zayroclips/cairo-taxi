// مشاة: جسم آدمي بأجزاء (راس · رقبة · صدر · حوض · دراعات · فخد · سمانة · جزمة)
// كل جزء InstancedMesh واحد — عدد الـdraw calls ثابت مهما كان عدد المشاة.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { rng, blobShadowMaterial } from './tex.js';
import { STREETS } from './city.js';

// على الأسفلت ولا على الرصيف؟ المشاة بيعبروا الشارع فمينفعش يفضلوا معلّيين ١٨ سم
function onRoad(x, z) {
  for (let k = 0; k < STREETS.length; k++) {
    const s = STREETS[k];
    if (s.axis === 'z') { if (z > s.from && z < s.to && Math.abs(x - s.c) < s.w / 2 - 0.15) return true; }
    else { if (x > s.from && x < s.to && Math.abs(z - s.c) < s.w / 2 - 0.15) return true; }
  }
  return false;
}

const SHIRTS = ['#2f5f8a', '#8a3a2f', '#3a6b46', '#6b5a8a', '#c9b48a', '#2a2f38', '#a8552f', '#e0e0d8', '#5a7a9a', '#8a7a3a', '#b23b32', '#2b6f7a'];
const PANTS = ['#2a2f38', '#3a3f48', '#5a5248', '#26303a', '#6b6558', '#1f2833'];
const SKIN = ['#c98d5e', '#a86b3f', '#e0b088', '#8a5a32', '#d9a878'];
const HAIR = ['#1b1b1f', '#2e2119', '#3f2a1c', '#5a4632', '#0f0f12', '#6b5b4a'];
const SHOES = ['#15171c', '#22262e', '#3a3f48', '#d8d5cc'];

// نسب الجسم (متر) — نفسها لكل المشاة، والتنويع في المقاس واللبس
const HIP_Y = 0.90, SHOULDER_Y = 1.33, THIGH_L = 0.44, SHIN_L = 0.42, ARM_L = 0.54;
const LEG_X = 0.095, ARM_X = 0.215;

const PARTS = ['torso', 'hips', 'neck', 'head', 'hair', 'armL', 'armR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'];

export class Pedestrians {
  constructor(scene, maxCount, loops) {
    this.scene = scene; this.loops = loops; this.count = maxCount;
    const skinMat = new StandardMaterial('pedSkin', scene);
    skinMat.diffuseColor = new Color3(1, 1, 1); skinMat.specularColor = new Color3(0.05, 0.05, 0.05);
    const clothMat = new StandardMaterial('pedCloth', scene);
    clothMat.diffuseColor = new Color3(1, 1, 1); clothMat.specularColor = new Color3(0.03, 0.03, 0.03);
    const hairMat = new StandardMaterial('pedHair', scene);
    hairMat.diffuseColor = new Color3(1, 1, 1); hairMat.specularColor = new Color3(0.08, 0.08, 0.08);
    const shoeMat = new StandardMaterial('pedShoe', scene);
    shoeMat.diffuseColor = new Color3(1, 1, 1); shoeMat.specularColor = new Color3(0.06, 0.06, 0.06);

    const mk = (name, builder, mat) => {
      const m = builder(); m.material = mat; m.name = name; m.isVisible = false;
      m.alwaysSelectAsActiveMesh = true;
      return m;
    };
    // صدر مدبّب (كتف أعرض من الوسط) ومقطع بيضاوي زي الإنسان مش مربع
    const torso = MeshBuilder.CreateCylinder('pTor', { height: 0.44, diameterTop: 0.365, diameterBottom: 0.29, tessellation: 8 }, scene);
    torso.scaling.z = 0.74; torso.bakeCurrentTransformIntoVertices();
    const armG = (n) => {
      const a = MeshBuilder.CreateCylinder(n, { height: ARM_L, diameterTop: 0.105, diameterBottom: 0.078, tessellation: 6 }, scene);
      return a;
    };
    const thighG = (n) => MeshBuilder.CreateCylinder(n, { height: THIGH_L, diameterTop: 0.172, diameterBottom: 0.136, tessellation: 6 }, scene);
    const shinG = (n) => MeshBuilder.CreateCylinder(n, { height: SHIN_L, diameterTop: 0.132, diameterBottom: 0.096, tessellation: 6 }, scene);
    const hairG = () => {
      const h = MeshBuilder.CreateSphere('pHa', { diameter: 0.238, segments: 6 }, scene);
      h.scaling.y = 0.66; h.bakeCurrentTransformIntoVertices();
      return h;
    };
    this.master = {
      torso: mk('pTor', () => torso, clothMat),
      hips: mk('pHips', () => MeshBuilder.CreateBox('hp', { width: 0.29, height: 0.175, depth: 0.215 }, scene), clothMat),
      neck: mk('pNeck', () => MeshBuilder.CreateCylinder('nk', { height: 0.09, diameter: 0.095, tessellation: 6 }, scene), skinMat),
      head: mk('pHead', () => MeshBuilder.CreateSphere('h', { diameter: 0.221, segments: 6 }, scene), skinMat),
      hair: mk('pHair', hairG, hairMat),
      armL: mk('pArmL', () => armG('al'), clothMat),
      armR: mk('pArmR', () => armG('ar'), clothMat),
      thighL: mk('pThighL', () => thighG('tl'), clothMat),
      thighR: mk('pThighR', () => thighG('tr'), clothMat),
      shinL: mk('pShinL', () => shinG('sl'), clothMat),
      shinR: mk('pShinR', () => shinG('sr'), clothMat),
      footL: mk('pFootL', () => MeshBuilder.CreateBox('fl', { width: 0.105, height: 0.065, depth: 0.235 }, scene), shoeMat),
      footR: mk('pFootR', () => MeshBuilder.CreateBox('fr', { width: 0.105, height: 0.065, depth: 0.235 }, scene), shoeMat)
    };
    // b334: ظل ملامس تحت كل ماشي — نفس الميش الأصلي لكل النسخ، draw call واحد
    const blobMat = blobShadowMaterial(scene, 'pedBlob', 0.5);
    const blobMaster = MeshBuilder.CreateGround('pBlob', { width: 0.95, height: 0.95 }, scene);
    blobMaster.material = blobMat; blobMaster.isVisible = false; blobMaster.isPickable = false;
    blobMaster.alwaysSelectAsActiveMesh = true;
    this.master.blob = blobMaster;
    for (const k of PARTS) this.master[k].registerInstancedBuffer('color', 4);
    this.inst = {};
    for (const k in this.master) {
      this.inst[k] = [];
      for (let i = 0; i < maxCount; i++) {
        const inst = this.master[k].createInstance('i_' + k + '_' + i);
        inst.isVisible = true; inst.alwaysSelectAsActiveMesh = true;
        inst.rotationQuaternion = null;
        this.inst[k].push(inst);
      }
    }
    const rand = rng(4242);
    this.peds = [];
    for (let i = 0; i < maxCount; i++) {
      const loop = loops[i % loops.length];
      const scale = 0.93 + rand() * 0.18;
      const p = {
        loop, t: rand() * loop.len, speed: (1.0 + rand() * 0.6) * scale, scale,
        phase: rand() * 6.28, build: 0.92 + rand() * 0.2,
        shirt: SHIRTS[(rand() * SHIRTS.length) | 0],
        pants: PANTS[(rand() * PANTS.length) | 0], skin: SKIN[(rand() * SKIN.length) | 0],
        hair: HAIR[(rand() * HAIR.length) | 0], shoe: SHOES[(rand() * SHOES.length) | 0]
      };
      p.gaitW = 4.4 * p.speed;   // تردد الخطوة: أسرع = خطوات أسرع
      this.peds.push(p);
      const c = Color3.FromHexString(p.shirt), pc = Color3.FromHexString(p.pants);
      const sc2 = Color3.FromHexString(p.skin), hc = Color3.FromHexString(p.hair), shc = Color3.FromHexString(p.shoe);
      this.inst.torso[i].instancedBuffers.color = c;
      this.inst.armL[i].instancedBuffers.color = c;
      this.inst.armR[i].instancedBuffers.color = c;
      this.inst.hips[i].instancedBuffers.color = pc;
      this.inst.thighL[i].instancedBuffers.color = pc;
      this.inst.thighR[i].instancedBuffers.color = pc;
      this.inst.shinL[i].instancedBuffers.color = pc;
      this.inst.shinR[i].instancedBuffers.color = pc;
      this.inst.head[i].instancedBuffers.color = sc2;
      this.inst.neck[i].instancedBuffers.color = sc2;
      this.inst.hair[i].instancedBuffers.color = hc;
      this.inst.footL[i].instancedBuffers.color = shc;
      this.inst.footR[i].instancedBuffers.color = shc;
    }
    this.max = maxCount;
    // b353 كان فيه طبقة موديلات GLB سكيند — الملف مش موجود في الريبو، فشيلناها.
    // السطرين دول للتوافق مع أي كود لسه بينده على setActorCount.
    this.actors = [];
    this.actorOn = 0;
  }

  setActorCount() { return { actors: 0, active: 0 }; }

  // عدد المشاة القريبين من نقطة (لرد الفعل على الكلاكس)
  near(x, z, r) {
    let n = 0;
    for (let i = 0; i < this.count; i++) {
      const p = this.peds[i];
      const q = p.loop.at(p.t);
      if (Math.hypot(q.x - x, q.z - z) <= (r || 16)) n++;
    }
    return n;
  }

  setCount(n) {
    this.count = Math.max(0, Math.min(n, this.max));
    for (let i = 0; i < this.max; i++) {
      const on = i < this.count;
      this.peds[i].visible = on;
      for (const k in this.inst) this.inst[k][i].setEnabled(on);
    }
  }

  /* b448 QA: مواقع المشاة الظاهرين — عشان نقدر نوقف الكاميرا جنب واحد ونقارن */
  positionsForQA() {
    const out = [];
    for (let i = 0; i < this.count; i++) {
      const p = this.peds[i];
      if (!p.visible) continue;
      const pos = p.loop.at(p.t);
      out.push({ x: Math.round(pos.x * 10) / 10, z: Math.round(pos.z * 10) / 10, scale: +(p.scale || 1).toFixed(2) });
      if (out.length >= 20) break;
    }
    return out;
  }

  update(dt, time, viewer) {
    const _t0 = performance.now();
    for (let i = 0; i < this.count; i++) {
      const p = this.peds[i];
      p.t += p.speed * dt;
      if (p.t > p.loop.len) p.t -= p.loop.len;
      const pos = p.loop.at(p.t);
      const d2 = viewer ? (pos.x - viewer.x) ** 2 + (pos.z - viewer.z) ** 2 : 0;
      const near = !viewer || d2 <= 70 ** 2;
      if (near !== p.visible) {
        p.visible = near;
        for (const k in this.inst) this.inst[k][i].setEnabled(near);
      }
      if (!near) continue;
      const full = d2 <= 45 * 45;   // قريب: شعر وجزم — بعيد: الجسم بس
      const hairI = this.inst.hair[i], fl = this.inst.footL[i], fr = this.inst.footR[i];
      if (hairI.isEnabled() !== full) { hairI.setEnabled(full); fl.setEnabled(full); fr.setEnabled(full); }

      const heading = Math.atan2(pos.nx, pos.nz);
      const sinH = Math.sin(heading), cosH = Math.cos(heading);
      const sc = p.scale, y0 = onRoad(pos.x, pos.z) ? 0.03 : 0.06;
      const put = (mesh, lx, ly, lz, rx, rz, sx, sy, sz) => {
        const wx = lx * cosH + lz * sinH;
        const wz = -lx * sinH + lz * cosH;
        mesh.position.set(pos.x + wx, y0 + ly, pos.z + wz);
        mesh.rotation.set(rx, heading, rz || 0);
        mesh.scaling.set(sc * (sx || 1), sc * (sy || 1), sc * (sz || 1));
      };
      // مشية: فخد بيتأرجح، سمانة بتثني من الركبة، دراع عكس الرجل
      const ph = p.phase + time * p.gaitW;
      const s1 = Math.sin(ph), s2 = Math.sin(ph + Math.PI);
      const bob = 0.016 * Math.abs(Math.cos(ph));
      const hipY = HIP_Y + bob, shY = SHOULDER_Y + bob;
      const lean = 0.05 + 0.02 * Math.sin(ph * 2);
      const dirY = (a) => -Math.cos(a), dirZ = (a) => -Math.sin(a);
      for (const side of [0, 1]) {
        const sgn = side ? 1 : -1;
        const s = side ? s2 : s1;
        const a1 = 0.40 * s;                                     // فخد: + ورا
        const a2 = 0.95 * Math.max(0, Math.sin((side ? ph + Math.PI : ph) + 1.15)); // ركبة تثني لورا
        const tx = LEG_X * sgn;
        put(this.inst[side ? 'thighR' : 'thighL'][i], tx, hipY + (THIGH_L / 2) * dirY(a1), (THIGH_L / 2) * dirZ(a1), a1, 0, 1, 1, 1);
        const kY = hipY + THIGH_L * dirY(a1), kZ = THIGH_L * dirZ(a1);
        const a12 = a1 + a2;
        put(this.inst[side ? 'shinR' : 'shinL'][i], tx, kY + (SHIN_L / 2) * dirY(a12), kZ + (SHIN_L / 2) * dirZ(a12), a12, 0, 1, 1, 1);
        const aY = kY + SHIN_L * dirY(a12), aZ = kZ + SHIN_L * dirZ(a12);
        put(side ? fr : fl, tx, aY - 0.028, aZ + 0.055, a12 * 0.35, 0, 1, 1, 1);
        // دراع عكس الرجل
        const aA = -0.42 * s;
        put(this.inst[side ? 'armR' : 'armL'][i], ARM_X * sgn, shY + (ARM_L / 2) * dirY(aA), (ARM_L / 2) * dirZ(aA), aA, -0.07 * sgn, 1, 1, 1);
      }
      put(this.inst.hips[i], 0, hipY - 0.02, 0, lean * 0.4, 0, p.build, 1, p.build);
      put(this.inst.torso[i], 0, hipY + 0.235, 0.005, lean, 0, p.build, 1, p.build);
      put(this.inst.neck[i], 0, hipY + 0.475, 0.005, lean * 0.5, 0, 1, 1, 1);
      put(this.inst.head[i], 0, hipY + 0.585, 0.008, -lean * 0.5, 0, 1, 1, 1);
      if (full) put(hairI, 0, hipY + 0.625, -0.012, -lean * 0.5, 0, 1, 1, 1);
      const bl = this.inst.blob[i];
      bl.position.set(pos.x, 0.045, pos.z);
      bl.rotation.set(0, 0, 0);
      bl.scaling.set(sc, 1, sc);
    }
    if (!this._ms) this._ms = [];
    this._ms.push(performance.now() - _t0);
    if (this._ms.length >= 60) {
      this.msAvg = this._ms.reduce((a, b) => a + b, 0) / this._ms.length;
      this._ms.length = 0;
    }
  }
  /* متوسط تكلفة update على ٦٠ فريم بالمللي — للقياس مش للعب */
  costMs() {
    if (this.msAvg !== undefined) return +this.msAvg.toFixed(3);
    if (this._ms && this._ms.length) return { partial: +(this._ms.reduce((a, b) => a + b, 0) / this._ms.length).toFixed(3), n: this._ms.length };
    return null;
  }
}

export function makeLoop(x0, z0, x1, z1) {
  const pts = [new Vector3(x0, 0, z0), new Vector3(x1, 0, z0), new Vector3(x1, 0, z1), new Vector3(x0, 0, z1)];
  const segs = []; let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const d = Vector3.Distance(a, b);
    segs.push({ a, b, d, start: len }); len += d;
  }
  return {
    len,
    at(t) {
      t = ((t % len) + len) % len;
      for (const s of segs) {
        if (t <= s.start + s.d) {
          const f = (t - s.start) / s.d;
          return { x: s.a.x + (s.b.x - s.a.x) * f, z: s.a.z + (s.b.z - s.a.z) * f, nx: (s.b.x - s.a.x) / s.d, nz: (s.b.z - s.a.z) / s.d };
        }
      }
      return { x: pts[0].x, z: pts[0].z, nx: 1, nz: 0 };
    }
  };
}
