const G = CT.game, W = CT.world, T = THREE;
CT.ui.startGame('free', { skipIntro: true });
for (let i = 0; i < 120; i++) { G.step(1/60); if (CT.SYS && CT.SYS.update) CT.SYS.update(1/60); }
const c = G.car;
G.pm.g.visible = false;
const kinds = ['hatch','sedan','suv','van'], cols = ['#b93a34','#e8e4dc','#2f4a6d','#d8d2c4'];
const row = [];
kinds.forEach((k, i) => {
  const m = CT.mkCar(cols[i], '#22262b', false, false, k);
  const x = c.x - 4.0 + i * 6.4, z = c.z + 14;
  m.g.position.set(x, .06, z); m.g.rotation.y = 1.5708;
  W.scene.add(m.g); row.push({ k, x: +x.toFixed(1) });
});
const cx = c.x - 0.1, cz = c.z + 14;
const cam = W.camera;
cam.fov = 40; cam.updateProjectionMatrix();
cam.position.set(cx + 9.0, 5.2, cz + 21.0); cam.lookAt(cx, .85, cz);
W.renderer.render(W.scene, cam);
W.renderer.render = function(){};
return { row, calls: W.renderer.info.render.calls };
