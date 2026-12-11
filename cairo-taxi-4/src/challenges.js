import { saveKey } from './qa-mode.js';
// التحديات: بوابات بعدّاد / بدون خدش / دريفت (من 3.1.0: modules/challenges.js)
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { STREETS } from './city.js';

const KEY = 'cairo-taxi4.chal.v1';

export const CHALLENGES = [
  { id: 'trial-corniche', kind: 'trial', name: 'تحدي الكورنيش', icon: '⏱', gates: 3, target: 95, prize: 60, desc: '٣ بوابات ورا بعض. كل ثانية بتفرق.' },
  { id: 'trial-downtown', kind: 'trial', name: 'وسط البلد في نص الليل', icon: '⏱', gates: 4, target: 130, prize: 90, desc: '٤ بوابات في شوارع وسط البلد.' },
  { id: 'nodamage-zamalek', kind: 'nodamage', name: 'بدون خدش', icon: '🛡', target: 0, prize: 80, desc: 'وصّل من غير ولا خبطة.' },
  { id: 'drift-night', kind: 'drift', name: 'دريفت الليل', icon: '↯', duration: 60, target: 1200, prize: 70, desc: 'دقيقة كاملة اجمع فيها أعلى سكور دريفت.' },
  { id: 'drift-market', kind: 'drift', name: 'دريفت السوق', icon: '↯', duration: 45, target: 900, prize: 80, desc: '٤٥ ثانية بين الزحمة.' },
  { id: 'trial-long', kind: 'trial', name: 'لفّة المعادي', icon: '⏱', gates: 5, target: 160, prize: 110, desc: '٥ بوابات على أطول شارع.' }
];

const readRec = () => { try { return JSON.parse(localStorage.getItem(saveKey(KEY)) || '{}') || {}; } catch (e) { return {}; } };
const writeRec = (v) => { try { localStorage.setItem(saveKey(KEY), JSON.stringify(v)); } catch (e) {} };

export function createChallenges(scene, taxi, hud, jobs) {
  const box = document.getElementById('chals');
  const list = box && box.querySelector('.clist');
  let meshes = [], gates = [], st = { id: null, kind: null, idx: 0, t0: 0, score: 0, damage: 0, lastSpeed: 0 };
  let rec = readRec();

  function dispose() {
    for (const m of meshes) { if (m.material) m.material.dispose(); m.dispose(); }
    meshes = []; gates = [];
  }

  function gatePos(i) {
    const s = STREETS[i % STREETS.length];
    const t = s.from + ((i * 0.29 + 0.18) % 1) * (s.to - s.from);
    return s.axis === 'z' ? { x: s.c, z: t } : { x: t, z: s.c };
  }

  function start(id) {
    const c = CHALLENGES.find((x) => x.id === id);
    if (!c) return;
    dispose();
    st = { id, kind: c.kind, idx: 0, t0: performance.now(), score: 0, damage: 0, lastSpeed: Math.abs(taxi.speed) };
    if (c.kind === 'trial') {
      for (let i = 0; i < c.gates; i++) {
        const g = gatePos(i + 2);
        const ring = MeshBuilder.CreateTorus('chGate' + i, { diameter: 11, thickness: 0.6, tessellation: 24 }, scene);
        ring.rotation.x = Math.PI / 2; ring.position.set(g.x, 3.2, g.z);
        const mat = new StandardMaterial('chMat' + i, scene);
        mat.emissiveColor = new Color3(1, 0.55, 0.15); mat.diffuseColor = new Color3(0, 0, 0);
        mat.disableLighting = true; ring.material = mat; ring.isPickable = false;
        meshes.push(ring); gates.push({ x: g.x, z: g.z, mat });
      }
    }
    if (hud.setJob) hud.setJob(c.icon + ' ' + c.name + ' · ابدأ');
    if (box) box.hidden = true;
  }

  function finish(ok, text) {
    const c = CHALLENGES.find((x) => x.id === st.id);
    if (ok) {
      jobs.addMoney(c.prize);
      rec[c.id] = Math.max(rec[c.id] || 0, Math.round(st.score));
      writeRec(rec);
    }
    if (hud.setJob) hud.setJob((ok ? '✅ ' : '❌ ') + c.name + ' · ' + text + (ok ? ' · +' + c.prize + ' ج.م' : ''));
    st.id = null; st.kind = null;
    dispose();
  }

  function update(dt, inp) {
    if (!st.kind) return;
    const c = CHALLENGES.find((x) => x.id === st.id);
    const p = taxi.root.position;
    const sp = Math.abs(taxi.speed);
    const secs = (performance.now() - st.t0) / 1000;

    if (st.kind === 'trial') {
      const g = gates[st.idx];
      if (!g) { finish(true, 'خلصت'); return; }
      const d = Math.hypot(g.x - p.x, g.z - p.z);
      if (d < 7) {
        g.mat.emissiveColor = new Color3(0.3, 0.4, 0.4);
        st.idx++;
        if (st.idx >= gates.length) { finish(secs <= c.target, secs.toFixed(1) + ' ث'); return; }
      }
      const left = Math.max(0, Math.round(c.target - secs));
      if (hud.setJob) hud.setJob(c.icon + ' ' + c.name + ' · بوابة ' + (st.idx + 1) + '/' + gates.length + ' · فاضل ' + left + ' ث');
      if (secs > c.target) finish(false, 'فات الوقت');
      return;
    }

    if (st.kind === 'drift') {
      const hand = Math.abs(sp) > 6 && !!(inp && inp.handbrake);
      if (hand) st.score += sp * dt * 12;
      const left = Math.max(0, Math.round(c.duration - secs));
      if (hud.setJob) hud.setJob(c.icon + ' ' + c.name + ' · سكور ' + Math.round(st.score) + ' · فاضل ' + left + ' ث');
      if (secs >= c.duration) finish(st.score >= c.target, 'سكور ' + Math.round(st.score));
      return;
    }

    if (st.kind === 'nodamage') {
      // خبطة = هبوط مفاجئ في السرعة (فرق أكتر من 7 م/ث في فريم)
      const drop = st.lastSpeed - sp;
      if (drop > 7) st.damage += drop;
      st.lastSpeed = sp;
      if (hud.setJob) hud.setJob(c.icon + ' ' + c.name + ' · خدوش ' + Math.round(st.damage) + ' · اتحرك ٤٠٠ م');
      st.score += sp * dt;
      if (st.damage > 12) { finish(false, 'خدشت العربية'); return; }
      if (st.score > 400) finish(true, 'وصلت نضيف');
    }
  }

  function render() {
    if (!list) return;
    const html = CHALLENGES.map((c) => {
      const best = rec[c.id] ? '<span class="cbest">أفضل ' + rec[c.id] + '</span>' : '';
      return '<button class="crow" data-ch="' + c.id + '"><b>' + c.icon + ' ' + c.name + '</b>' +
        '<span>' + c.desc + '</span>' + best + '<i>+' + c.prize + ' ج.م</i></button>';
    }).join('');
    list.innerHTML = html;
  }

  if (box) box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) { if (e.target === box) box.hidden = true; return; }
    if (b.dataset.ch) start(b.dataset.ch);
    if (b.dataset.close) box.hidden = true;
  });

  return {
    open() { render(); if (box) box.hidden = false; },
    close() { if (box) box.hidden = true; },
    start, update,
    active: () => st.id
  };
}
