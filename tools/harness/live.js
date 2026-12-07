const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--window-size=1024,640','--mute-audio'] });
  const p = await b.newPage(); await p.setViewport({ width: 1024, height: 640 });
  const errs = [], logs = [], failed = [];
  p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 300)));
  p.on('console', m => { if (m.type() === 'error') logs.push(m.text().slice(0, 200)); });
  p.on('requestfailed', r => failed.push(r.url().slice(-60) + ' ' + (r.failure() && r.failure().errorText)));
  await p.goto('https://zayroclips.github.io/cairo-taxi/?v=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 });
  let booted = false;
  try { await p.waitForFunction(() => { const b = document.getElementById('boot'); return window.CT && CT.world && CT.world.renderer && b && b.classList.contains('hidden'); }, { timeout: 180000, polling: 500 }); booted = true; } catch (e) {}
  const r = await p.evaluate(() => {
    const G = CT.game, W = CT.world;
    CT.ui.startGame('free', { skipIntro: true });
    for (let i = 0; i < 90; i++) { G.step(1/60); if (CT.SYS && CT.SYS.update) CT.SYS.update(1/60); }
    G.render(1/60);
    return { calls: W.renderer.info.render.calls, tris: W.renderer.info.render.triangles, wh: G.pm.wh ? G.pm.wh.length : -1, rev: THREE.REVISION };
  });
  await p.screenshot({ path: '/downloads/shots/live.png' });
  console.log(JSON.stringify({ booted, r, pageErrors: errs, consoleErrors: logs.slice(0,10), failed }, null, 1));
  await b.close();
})();
