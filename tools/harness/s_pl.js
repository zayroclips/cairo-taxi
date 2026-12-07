const G = CT.game, W = CT.world;
CT.ui.startGame('free', { skipIntro: true });
for (let i = 0; i < 120; i++) { G.step(1/60); if (CT.SYS && CT.SYS.update) CT.SYS.update(1/60); }
G.render(1/60);
const c = G.car, cam = W.camera;
const a = c.h + 2.45, d = 9.0;
cam.fov = 30; cam.updateProjectionMatrix();
cam.position.set(c.x + Math.cos(a) * d, 2.0, c.z + Math.sin(a) * d);
cam.lookAt(c.x, .78, c.z);
W.renderer.render(W.scene, cam);
W.renderer.render = function(){};
return { wheels: G.pm.wh ? G.pm.wh.length : -1, calls: W.renderer.info.render.calls };
