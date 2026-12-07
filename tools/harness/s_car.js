const G = CT.game, W = CT.world, Tr = CT.traffic, Pd = CT.peds;
CT.ui.startGame('free', { skipIntro: true });
const frames = (n, dt) => { for (let i = 0; i < n; i++) { G.step(dt); if (CT.SYS && CT.SYS.update) CT.SYS.update(dt); } };
frames(180, 1 / 60);
// find nearest traffic car to player
const c = G.car;
let best = null, bd = 1e9;
for (const v of Tr.list) { if (!v.on || !v.m.g.visible) continue; const d = Math.hypot(v.x - c.x, v.z - c.z); if (d < bd) { bd = d; best = v; } }
const T = THREE;
const cam = W.camera;
const look = best || { x: c.x, z: c.z, h: 0 };
const dist = 7.5, hgt = 1.7;
cam.fov = 40; cam.updateProjectionMatrix();
cam.position.set(look.x + Math.cos(look.h + 2.3) * dist, hgt, look.z + Math.sin(look.h + 2.3) * dist);
cam.lookAt(look.x, 0.85, look.z);
W.renderer.render(W.scene, cam);
W.renderer.render = function () { };
return {
  mode: G.mode, running: G.running, playerAt: [c.x.toFixed(1), c.z.toFixed(1)],
  car: best ? { kind: best.kind, d: bd.toFixed(1), at: [best.x.toFixed(1), best.z.toFixed(1)] } : null,
  calls: W.renderer.info.render.calls, tris: W.renderer.info.render.triangles,
  quality: CT.getAutoQ ? CT.getAutoQ() : -1, peds: Pd.count, cars: Tr.count,
  gl: W.renderer.getContext().getParameter(W.renderer.getContext().VERSION)
};
