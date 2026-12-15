const G = CT.game, W = CT.world;
CT.ui.startGame('free', { skipIntro: true });
for (let i = 0; i < 90; i++) { G.step(1/60); if (CT.SYS && CT.SYS.update) CT.SYS.update(1/60); }
// امشي شوية عشان العربية تدخل الشارع
G.keys.g = 1;
for (let i = 0; i < 240; i++) { G.step(1/60); if (CT.SYS && CT.SYS.update) CT.SYS.update(1/60); }
G.keys.g = 0;
for (let i = 0; i < 60; i++) { G.step(1/60); if (CT.SYS && CT.SYS.update) CT.SYS.update(1/60); }
G.render(1/60);
W.renderer.render = function(){};
return { speed: +(Math.abs(G.car.v) * 3.6).toFixed(0), at: [+G.car.x.toFixed(0), +G.car.z.toFixed(0)], calls: W.renderer.info.render.calls };
