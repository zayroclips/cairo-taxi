// مشاة: 6 أجزاء × InstancedMesh = 6 draw calls لكل المشاة
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { rng, blobShadowMaterial } from './tex.js';
import { STREETS } from './city.js';
import { humanActor } from './character-asset.js';   // b353: المشاة الواقعيين (سكيند، GLB موجود)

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

export class Pedestrians {
  constructor(scene, maxCount, loops) {
    this.scene = scene; this.loops = loops; this.count = maxCount;
    const skinMat = new StandardMaterial('pedSkin', scene);
    skinMat.diffuseColor = new Color3(1, 1, 1); skinMat.specularColor = new Color3(0.04, 0.04, 0.04);
    const clothMat = new StandardMaterial('pedCloth', scene);
    clothMat.diffuseColor = new Color3(1, 1, 1); clothMat.specularColor = new Color3(0.03, 0.03, 0.03);

    const mk = (name, builder, mat) => {
      const m = builder(); m.material = mat; m.name = name; m.isVisible = false;
      m.alwaysSelectAsActiveMesh = true;
      return m;
    };
    this.master = {
      torso: mk('pTor', () => MeshBuilder.CreateBox('t', { width: 0.4, height: 0.62, depth: 0.23 }, scene), clothMat),
      /* b446: الراس كانت سفيرة ٦×٦ = ٢٥٦ مثلث للنسخة الواحدة، و٤٠٠ نسخة في المدينة
         = ١٠٢٫٤٠٠ مثلث (١٦٪ من المشهد) لراس قطرها ٢٣ سنتي. ٣×٣ = ٦٤ مثلث، ونفس الحجم
         ونفس اللون ونفس المكان — الفرق مش باين على ١٩٥×٤٢٢. */
      head: mk('pHead', () => MeshBuilder.CreateSphere('h', { diameter: 0.23, segments: 2 }, scene), skinMat),
      armL: mk('pArmL', () => MeshBuilder.CreateBox('al', { width: 0.1, height: 0.56, depth: 0.11 }, scene), clothMat),
      armR: mk('pArmR', () => MeshBuilder.CreateBox('ar', { width: 0.1, height: 0.56, depth: 0.11 }, scene), clothMat),
      legL: mk('pLegL', () => MeshBuilder.CreateBox('ll', { width: 0.13, height: 0.82, depth: 0.15 }, scene), clothMat),
      legR: mk('pLegR', () => MeshBuilder.CreateBox('lr', { width: 0.13, height: 0.82, depth: 0.15 }, scene), clothMat)
    };
    // b334: ظل ملامس تحت كل ماشي — نفس الميش الأصلي لكل النسخ، draw call واحد
    const blobMat = blobShadowMaterial(scene, 'pedBlob', 0.5);
    const blobMaster = MeshBuilder.CreateGround('pBlob', { width: 0.95, height: 0.95 }, scene);
    blobMaster.material = blobMat; blobMaster.isVisible = false; blobMaster.isPickable = false;
    blobMaster.alwaysSelectAsActiveMesh = true;
    this.master.blob = blobMaster;
    for (const k of ['torso', 'armL', 'armR', 'legL', 'legR', 'head']) this.master[k].registerInstancedBuffer('color', 4);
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
        phase: rand() * 6.28, shirt: SHIRTS[(rand() * SHIRTS.length) | 0],
        pants: PANTS[(rand() * PANTS.length) | 0], skin: SKIN[(rand() * SKIN.length) | 0]
      };
      this.peds.push(p);
      const c = Color3.FromHexString(p.shirt), pc = Color3.FromHexString(p.pants), sc = Color3.FromHexString(p.skin);
      this.inst.torso[i].instancedBuffers.color = c;
      this.inst.armL[i].instancedBuffers.color = c;
      this.inst.armR[i].instancedBuffers.color = c;
      this.inst.legL[i].instancedBuffers.color = pc;
      this.inst.legR[i].instancedBuffers.color = pc;
      this.inst.head[i].instancedBuffers.color = sc;
    }
    this.max = maxCount;
    /* b353: طبقة المشاة الواقعيين — عدد محدود (سكيند = تكلفة CPU) بياخد أقرب المشاة للاعب،
       والباقي يفضل بالموديل الرخيص. الأرقام في التقارير. */
    this.actors = [];
    this.actorOn = 0;
  }

  /* إنشاء/تشغيل N موديل سكيند. lazy: مفيش أي تحميل أو إنشاء قبل ما تتطلب. */
  setActorCount(n) {
    const want = Math.max(0, Math.min(n | 0, 16, this.max));
    while (this.actors.length < want) {
      const h = humanActor(this.scene);
      this.actors.push({ h, ped: -1 });
    }
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      const on = i < want;
      if (!on && a.ped >= 0) { const p = this.peds[a.ped]; if (p) p.actor = null; }
      if (!on) a.ped = -1;
      a.h.show(on);
    }
    this.actorOn = want;
    return { actors: this.actors.length, active: want };
  }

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

  /* b448 QA: مواقع المشاة الظاهرين — عشان نقدر نوقف الكاميرا جنب واحد ونقارن الراس */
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
    const _t0 = performance.now();   // b354: قياس تكلفة المشاة
    if (this.actorOn) {
      // أقرب المشاة للاعب ياخدوا الموديل الواقعي
      /* b371: كان كل فريم بيبني مصفوفة لكل مشاة + sort كامل لاختيار أقرب ١٠
         (~١٢ ألف مصفوفة صغيرة في الثانية). بقى مرة كل ٠.٢٥ ث، باختيار أفضل K
         بإدخال في مصفوفة ثابتة — مفيش sort ومفيش تخصيص لكل عنصر. */
      const K = this.actorOn;
      const nowMs = performance.now();
      if (!this._nearAt || nowMs - this._nearAt > 250) {
        this._nearAt = nowMs;
        const bi = this._nearIdx || (this._nearIdx = new Array(K).fill(-1));
        const bd = this._nearD || (this._nearD = new Array(K).fill(Infinity));
        for (let k = 0; k < K; k++) { bi[k] = -1; bd[k] = Infinity; }
        for (let i = 0; i < this.count; i++) {
          const p = this.peds[i];
          if (!p.visible) continue;
          const q = p.loop.at(p.t);
          const d2 = viewer ? (q.x - viewer.x) ** 2 + (q.z - viewer.z) ** 2 : 0;
          if (d2 >= bd[K - 1]) continue;
          let j = K - 1;
          while (j > 0 && bd[j - 1] > d2) { bd[j] = bd[j - 1]; bi[j] = bi[j - 1]; j--; }
          bd[j] = d2; bi[j] = i;
        }
      }
      const cand = this._nearIdx || [];
      const take = Math.min(this.actorOn, cand.length);
      for (let k = 0; k < this.actors.length; k++) {
        const a = this.actors[k];
        const wantPed = (k < take && cand[k] >= 0) ? cand[k] : -1;
        if (a.ped !== wantPed) {
          if (a.ped >= 0) { const old = this.peds[a.ped]; if (old) old.actor = null; }
          a.ped = wantPed;
          if (wantPed >= 0) this.peds[wantPed].actor = a;
        }
      }
      for (let i = 0; i < this.count; i++) this.peds[i].actor = this.peds[i].actor || null;
    }
    for (let i = 0; i < this.count; i++) {
      const p = this.peds[i];
      p.t += p.speed * dt;
      if (p.t > p.loop.len) p.t -= p.loop.len;
      const pos = p.loop.at(p.t);
      /* b459: ١٤٥م كان بعيد أوي — راس المشاة ٢٣ سنتي، يعني مش باينة بعد ٧٠م أصلاً.
       المدى ده كان بيخلي لحد ٤٠٠ ماشي × ~٢٠٠ مثلث يتنفذوا كل فريم. */
      const near = !viewer || (pos.x - viewer.x) ** 2 + (pos.z - viewer.z) ** 2 <= 70 ** 2;
      if (near !== p.visible) {
        p.visible = near;
        for (const k in this.inst) this.inst[k][i].setEnabled(near);
      }
      if (!near) continue;
      const heading = Math.atan2(pos.nx, pos.nz);
      if (p.actor) {
        const h = p.actor.h;
        const yA = onRoad(pos.x, pos.z) ? 0.03 : 0.06;
        h.root.position.set(pos.x, yA, pos.z);
        h.root.rotation.y = heading;
        h.root.scaling.setAll(p.scale);
        for (const k of ['torso', 'head', 'armL', 'armR', 'legL', 'legR']) this.inst[k][i].setEnabled(false);
        const bl2 = this.inst.blob[i];
        bl2.position.set(pos.x, 0.045, pos.z); bl2.rotation.set(0, 0, 0); bl2.scaling.set(p.scale, 1, p.scale);
        continue;
      }
      for (const k of ['torso', 'head', 'armL', 'armR', 'legL', 'legR']) {
        if (!this.inst[k][i].isEnabled()) this.inst[k][i].setEnabled(true);
      }
      const walk = Math.sin(time * 7.2 + p.phase);
      const bob = Math.abs(walk) * 0.02 * p.scale;
      const sc = p.scale;
      const baseY = (onRoad(pos.x, pos.z) ? 0.03 : 0.06) + bob; // الرصيف ١٦ سم — على الأسفلت ينزل
      const setP = (mesh, lx, ly, lz, rx, rz) => {
        mesh.position.set(pos.x, 0, pos.z);
        mesh.rotation.set(0, heading, 0);
        mesh.scaling.set(sc, sc, sc);
        // إزاحة محلية
        const sinH = Math.sin(heading), cosH = Math.cos(heading);
        const wx = lx * cosH + lz * sinH;
        const wz = -lx * sinH + lz * cosH;
        mesh.position.set(pos.x + wx, baseY + ly, pos.z + wz);
        mesh.rotation.set(rx, heading, rz);
      };
      setP(this.inst.torso[i], 0, 1.02, 0, 0, 0);
      setP(this.inst.head[i], 0, 1.46, 0, 0, 0);
      // b329: تقليل مدى تأرجح الإيد والرجل — ٠٫٧٥ راديان كانت بتخلي الرجلين
      // يتقاطعوا في شكل X من قريب فالماشي كان بيبان سيلويت مسطّح مش إنسان
      setP(this.inst.armL[i], -0.26, 1.0, 0, walk * 0.42, 0.05);
      setP(this.inst.armR[i], 0.26, 1.0, 0, -walk * 0.42, -0.05);
      const bl = this.inst.blob[i];
      bl.position.set(pos.x, 0.045, pos.z);
      bl.rotation.set(0, 0, 0);
      bl.scaling.set(sc, 1, sc);
      setP(this.inst.legL[i], -0.11, 0.55, 0, -walk * 0.34, 0);
      setP(this.inst.legR[i], 0.11, 0.55, 0, walk * 0.34, 0);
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
