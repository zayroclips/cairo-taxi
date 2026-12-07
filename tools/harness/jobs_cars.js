// شغل الكاميرا/اللقطات: node shot2.js jobs_cars.js
const PRE = `
const G = CT.game, W = CT.world, Tr = CT.traffic, Pd = CT.peds, T = THREE;
CT.ui.startGame('free', { skipIntro: true });
const step = (n, dt) => { for (let i = 0; i < n; i++) { G.step(dt); if (CT.SYS && CT.SYS.update) CT.SYS.update(dt); } };
step(120, 1/60);
const R = W.renderer.render.bind(W.renderer);
const cam = W.camera;
// خلي حلقة اللعبة ترسم بكاميرتنا بدل كاميرا اللعب
G.render = function(){ R(W.scene, cam); };
const raf = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
const look = async (cx, cy, cz, px, py, pz, fov) => {
  cam.fov = fov || 38; cam.updateProjectionMatrix();
  cam.position.set(px, py, pz); cam.lookAt(cx, cy, cz);
  R(W.scene, cam); await raf();
};
`;

const NEAR = `
let best = null, bd = 1e9;
for (const v of Tr.list) { if (!v.on || !v.m.g.visible) continue; const d = Math.hypot(v.x - G.car.x, v.z - G.car.z); if (d < bd) { bd = d; best = v; } }
`;

module.exports = [
  { name: 'cars_setup', js: PRE + `
const c = G.car;
await look(c.x, 1.0, c.z, c.x + 9, 3.0, c.z + 9, 45);
return { mode: G.mode, calls: W.renderer.info.render.calls, tris: W.renderer.info.render.triangles };` },
  { name: 'car_traffic', js: PRE + NEAR + `
if (!best) return { none: true };
G.pm.g.visible = false;
const a = best.h + 2.35, d = 8.5;
await look(best.x, .75, best.z, best.x + Math.cos(a) * d, 1.9, best.z + Math.sin(a) * d, 30);
return { kind: best.kind, at: [+best.x.toFixed(1), +best.z.toFixed(1)] };
` },
  { name: 'car_player', js: PRE + `
const c = G.car, a = c.h + 2.45, d = 9.0;
await look(c.x, .78, c.z, c.x + Math.cos(a) * d, 2.0, c.z + Math.sin(a) * d, 30);
return { at: [+c.x.toFixed(1), +c.z.toFixed(1)] };
` },
  { name: 'car_fleet', js: PRE + `
const c = G.car;
G.pm.g.visible = false;
const kinds = ['hatch','sedan','suv','van'], cols = ['#b93a34','#e8e4dc','#2f4a6d','#d8d2c4'];
const row = [];
kinds.forEach((k, i) => {
  const m = CT.mkCar(cols[i], '#22262b', false, false, k);
  const x = c.x - 4.0 + i * 2.6, z = c.z + 14;
  m.g.position.set(x, .06, z); m.g.rotation.y = 1.5708;
  W.scene.add(m.g); row.push({ k, x: +x.toFixed(1), z: +z.toFixed(1) });
});
const cx = c.x - 0.1, cz = c.z + 14;
await look(cx, .80, cz, cx + 2.0, 3.4, cz + 13.0, 40);
return { row };
` },
  { name: 'wheel', js: PRE + `
const c = G.car;
G.pm.g.visible = false;
const m = CT.mkCar('#e8e4dc', '#22262b', false, false, 'sedan');
m.g.position.set(c.x, .06, c.z + 6); m.g.rotation.y = 1.5708; W.scene.add(m.g);
await look(c.x, .35, c.z + 6 - 1.32, c.x + 1.2, .55, c.z + 6 - 1.32 + 2.2, 30);
return { ok: 1 };
` },
  { name: 'street', js: PRE + `
const c = G.car, h = c.h;
await look(c.x + Math.sin(h) * 16, 1.4, c.z - Math.cos(h) * 16, c.x - Math.sin(h) * 8, 4.0, c.z + Math.cos(h) * 8, 62);
return { ok: 1 };
` }
];
