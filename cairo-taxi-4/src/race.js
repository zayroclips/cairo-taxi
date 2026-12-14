import { saveKey } from './qa-mode.js';
// السباق: بوابات ولفّات وعدّاد وقت وأفضل زمن (من 3.1.0: game.js race)
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { STREETS } from './city.js';
import { isEn } from './i18n.js';

const BEST_KEY = 'cairo-taxi4.race.best.v1';

export function createRace(scene, taxi, hud, jobs) {
  const box = document.getElementById('race');
  const big = box && box.querySelector('.rbig');
  const sub = box && box.querySelector('.rsub');
  let finishTimer=0, gates = [], meshes = [], state = 'idle', lap = 1, laps = 2, idx = 0, t0 = 0, cd = 0, finishedSeconds = 0, best = readBest();

  function readBest() { try { const saved=localStorage.getItem(saveKey(BEST_KEY)); if(saved===null)return null; const n=Number(saved); return Number.isFinite(n)&&n>=0?n:null; } catch(e){return null;} }
  function writeBest(v) { try { localStorage.setItem(saveKey(BEST_KEY), String(v)); } catch (e) {} }

  /* b345: حلبة مقفولة — مسار واحد ثابت حوالين بلوك ٢×٢ في شبكة الشوارع،
     بدل ٤ بوابات عشوائية على شوارع مفتوحة. نقطة البداية/النهاية بتتحط عند أقرب
     نقطة على المسار للعربية، فاللاعب مش محتاج يتنقل قبل ما يبدأ. */
  const CIRCUIT = (() => {
    const ns = STREETS.filter((s) => s.axis === 'z').sort((a, b) => a.c - b.c);
    const ew = STREETS.filter((s) => s.axis === 'x').sort((a, b) => a.c - b.c);
    if (ns.length < 6 || ew.length < 6) return null;
    const i0 = 2, i1 = 4, j0 = 2, j1 = 4;            // بلوكين × بلوكين (١٨٠م × ١٨٠م)، بعيد عن ميدان التحرير
    const x0 = ns[i0].c, x1 = ns[i1].c, z0 = ew[j0].c, z1 = ew[j1].c;
    const wNS = ns[i0].w, wEW = ew[j0].w;
    const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    const pts = [];
    const STEP = 4;
    for (let k = 0; k < 4; k++) {
      const a = corners[k], b = corners[(k + 1) % 4];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len = Math.hypot(dx, dz), n = Math.max(1, Math.round(len / STEP));
      for (let t = 0; t < n; t++) {
        const f = t / n;
        pts.push({ x: a[0] + dx * f, z: a[1] + dz * f, dx: dx / len, dz: dz / len, roadW: (k % 2 === 0 ? wEW : wNS) });
      }
    }
    return { pts, x0, x1, z0, z1, wNS, wEW };
  })();

  function nearestOnCircuit(p) {
    if (!CIRCUIT) return 0;
    let best = 0, bd = Infinity;
    for (let i = 0; i < CIRCUIT.pts.length; i++) {
      const q = CIRCUIT.pts[i];
      const d = (q.x - p.x) * (q.x - p.x) + (q.z - p.z) * (q.z - p.z);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  let startIdx = 0, finishMesh = null, finishMat = null;

  function build(n) {
    dispose();
    gates = [];
    const p = taxi && taxi.root ? taxi.root.position : { x: 0, z: 0 };
    const total = CIRCUIT ? CIRCUIT.pts.length : 0;
    startIdx = total ? nearestOnCircuit(p) : 0;
    const count = n || 8;
    for (let i = 0; i < count; i++) {
      const q = CIRCUIT ? CIRCUIT.pts[(startIdx + Math.round((i + 1) * total / count)) % total] : { x: 0, z: 0 };
      const ring = MeshBuilder.CreateTorus('raceGate' + i, { diameter: 11, thickness: 0.6, tessellation: 28 }, scene);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(q.x, 3.2, q.z);
      const mat = new StandardMaterial('raceGateMat' + i, scene);
      mat.emissiveColor = new Color3(0.2, 0.75, 1); mat.diffuseColor = new Color3(0, 0, 0);
      mat.disableLighting = true; ring.material = mat; ring.isPickable = false;
      meshes.push(ring);
      gates.push({ x: q.x, z: q.z, ring, mat });
    }
    // خط البداية/النهاية: شريط عريض على الأسفلت عند نقطة البداية
    if (CIRCUIT && total) {
      const s0 = CIRCUIT.pts[startIdx];
      finishMesh = MeshBuilder.CreateBox('raceFinishLine', { width: 1.6, height: 0.06, depth: (s0.roadW || 20) * 0.92 }, scene);
      finishMesh.position.set(s0.x, 0.05, s0.z);
      finishMesh.rotation.y = Math.atan2(s0.dx, s0.dz);
      finishMat = new StandardMaterial('raceFinishMat', scene);
      finishMat.emissiveColor = new Color3(1, 1, 1); finishMat.diffuseColor = new Color3(0.85, 0.85, 0.85);
      finishMat.disableLighting = false; finishMesh.material = finishMat; finishMesh.isPickable = false;
      meshes.push(finishMesh);
    }
  }

  function dispose() {
    for (const m of meshes) { if (m.material) m.material.dispose(); m.dispose(); }
    meshes = []; gates = []; finishMesh = null; finishMat = null;
  }

  function highlight() {
    for (let i = 0; i < gates.length; i++) {
      const on = i === idx;
      gates[i].mat.emissiveColor = on ? new Color3(0.25, 1, 0.5) : new Color3(0.18, 0.5, 0.8);
    }
  }

  function start(nLaps) {
    clearTimeout(finishTimer);finishTimer=0;
    laps = nLaps || 2;
    build(8);
    idx = 0; lap = 1; state = 'count'; cd = 3.0; t0 = 0;
    highlight();
    if (box) box.hidden = false;
    // لوحة «اختار راكب» مالهاش لازمة وسط السباق
    try { document.body.classList.add('racing'); } catch (e) {}
    if (hud.setJob) hud.setJob(isEn() ? ('Race · closed circuit · ' + (laps === 1 ? '1 lap' : laps + ' laps') + ' · 8 gates') : ('سباق · حلبة مقفولة · ' + (laps === 1 ? 'لفّة واحدة' : laps + ' لفّات') + ' · ٨ بوابات'));
  }

  function stop() {
    clearTimeout(finishTimer);finishTimer=0;
    state = 'idle'; dispose();
    try { document.body.classList.remove('racing'); } catch (e) {}
    if (box) box.hidden = true;
    if (hud.setJob) hud.setJob(isEn() ? 'Waiting for a new trip…' : 'استنى مشوار جديد…');
  }

  function finish(secs=(performance.now()-t0)/1000) {
    if(state!=='run')return null;
    const walletBefore=jobs.money();
    finishedSeconds=secs;
    const prize = 90 + Math.round(Math.max(0, 180 - secs) * 2);
    jobs.addMoney(prize);
    const isBest = best===null || secs<best;
    if (isBest) { best = secs; writeBest(best); }
    state = 'done';
    try { document.body.classList.remove('racing'); } catch (e) {}
    if (big) big.textContent = isEn() ? ('Done! ' + secs.toFixed(1) + ' s') : ('خلصت! ' + secs.toFixed(1) + ' ث');
    if (sub) sub.textContent = isEn() ? ('+' + prize + ' EGP' + (isBest ? ' · New best time' : ' · Best ' + best.toFixed(1) + ' s')) : ('+' + prize + ' ج.م' + (isBest ? ' · أفضل زمن جديد' : ' · أفضل ' + best.toFixed(1) + ' ث'));
    if (hud.setJob) hud.setJob(isEn() ? ('Race done · ' + secs.toFixed(1) + ' s · +' + prize + ' EGP') : ('سباق خلص · ' + secs.toFixed(1) + ' ث · +' + prize + ' ج.م'));
    finishTimer=setTimeout(stop, 3500);
    return {seconds:secs,reward:prize,walletBefore,walletAfter:jobs.money(),best};
  }

  function update(dt) {
    if (state === 'idle') return;
    if (state === 'count') {
      cd -= dt;
      const n = Math.max(1, Math.ceil(cd));
      if (big) big.textContent = cd > 0 ? String(n) : (isEn() ? 'Go!' : 'يلا!');
      /* b346: العنوان الفرعي في العد التنازلي كان بيكرر نفس سطر المشوار اللي تحت العربية —
         بقى فاضي، والعدّاد الكبير لوحده هو اللي بيبان. */
      if (sub) sub.textContent = '';
      if (cd <= 0) { state = 'run'; t0 = performance.now(); if (box) box.hidden = true; }
      return;
    }
    if (state !== 'run') return;
    const p = taxi.root.position;
    const g = gates[idx];
    const d = Math.hypot(g.x - p.x, g.z - p.z);
    if (d < 7) {
      idx++;
      if (idx >= gates.length) {
        idx = 0;
        if (lap >= laps) { finish(); return; }
        lap++;
      }
      highlight();
    }
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    if (hud.setJob) hud.setJob(isEn() ? ('Race · lap ' + lap + '/' + laps + ' · gate ' + (idx + 1) + '/' + gates.length + ' · ' + secs + ' s') : ('سباق · لفّة ' + lap + '/' + laps + ' · بوابة ' + (idx + 1) + '/' + gates.length + ' · ' + secs + ' ث'));
  }

  return {start,stop,update,state:()=>state,best:()=>best??0,
    finishForQA:finish,
    snapshot:()=>({active:state==='count'||state==='run',lap:state==='idle'?null:lap,
      gate:state==='idle'||state==='done'?null:idx+1,elapsed:state==='run'?(performance.now()-t0)/1000:state==='done'?finishedSeconds:0})};
}
