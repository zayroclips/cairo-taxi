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

  function gateAt(i) {
    // بوابات على شبكة الشوارع، كل واحدة بعيدة عن اللي قبلها
    const s = STREETS[i % STREETS.length];
    const t = s.from + ((i * 0.37 + 0.2) % 1) * (s.to - s.from);
    return s.axis === 'z' ? { x: s.c, z: t } : { x: t, z: s.c };
  }

  function build(n) {
    dispose();
    gates = [];
    for (let i = 0; i < n; i++) {
      const g = gateAt(i + 1);
      const ring = MeshBuilder.CreateTorus('raceGate' + i, { diameter: 11, thickness: 0.6, tessellation: 28 }, scene);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(g.x, 3.2, g.z);
      const mat = new StandardMaterial('raceGateMat' + i, scene);
      mat.emissiveColor = new Color3(0.2, 0.75, 1); mat.diffuseColor = new Color3(0, 0, 0);
      mat.disableLighting = true; ring.material = mat; ring.isPickable = false;
      meshes.push(ring);
      gates.push({ x: g.x, z: g.z, ring, mat });
    }
  }

  function dispose() {
    for (const m of meshes) { if (m.material) m.material.dispose(); m.dispose(); }
    meshes = []; gates = [];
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
    build(4);
    idx = 0; lap = 1; state = 'count'; cd = 3.0; t0 = 0;
    highlight();
    if (box) box.hidden = false;
    // لوحة «اختار راكب» مالهاش لازمة وسط السباق
    try { document.body.classList.add('racing'); } catch (e) {}
    if (hud.setJob) hud.setJob(isEn() ? ('Race · ' + (laps === 1 ? '1 lap' : laps + ' laps') + ' · 4 gates') : ('سباق · ' + (laps === 1 ? 'لفّة واحدة' : laps + ' لفّات') + ' · 4 بوابات'));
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
      if (sub) sub.textContent = isEn() ? ('Race · ' + (laps === 1 ? '1 lap' : laps + ' laps')) : ('سباق · ' + (laps === 1 ? 'لفّة واحدة' : laps + ' لفّات'));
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
