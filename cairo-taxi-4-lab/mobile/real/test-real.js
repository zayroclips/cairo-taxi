const puppeteer = require('puppeteer-core');
const fs = require('fs');
const URL = process.env.URL || 'http://127.0.0.1:8830/cairo-taxi/cairo-taxi-4-lab/mobile/real/';
const OUT = process.env.OUT || '/downloads/ct4real/shots';
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader',
           '--enable-unsafe-swiftshader', '--mute-audio']
  });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 200)));
  p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push('console: ' + m.text().slice(0, 160)); });

  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction('window.__ct4 && window.CT4 && document.querySelector("#pad [data-ctl=\'gas\']")', { timeout: 90000 });
  await sleep(3000);

  const cdp = await p.target().createCDPSession();
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const center = id => p.evaluate(id => {
    const e = document.querySelector('[data-ctl="' + id + '"]'); if (!e) return null;
    const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, id);
  const st = () => p.evaluate(() => ({
    kmh: +window.__ct4.vehicle.speed().toFixed(2),
    heading: +window.__ct4.vehicle.heading().toFixed(3),
    z: +window.__ct4.vehicle.pos()[2].toFixed(2),
    x: +window.__ct4.vehicle.pos()[0].toFixed(2),
    cam: (() => { const c = window.__ct4.scene.activeCamera; return [+c.position.x.toFixed(1), +c.position.y.toFixed(1), +c.position.z.toFixed(1)]; })(),
    q: window.__ct4.quality(),
    qLayer: window.__ct4Adapter.qualityLevel()
  }));

  // quality path: does the mobile layer's level actually reach the engine?
  const qTest = await p.evaluate(() => {
    const before = window.__ct4.quality();
    window.CT4.quality.set('low', { pin: true });
    const afterLow = window.__ct4.quality();
    window.CT4.quality.set('high', { pin: true });
    const afterHigh = window.__ct4.quality();
    window.CT4.quality.set('low', { pin: true });
    return { before, afterLow, afterHigh, back: window.__ct4.quality() };
  });
  await sleep(1500);

  const geo = await p.evaluate(() => {
    const box = (el, id) => { const r = el.getBoundingClientRect(); return { id, x: +r.left.toFixed(1), y: +r.top.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; };
    const out = { vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio, pad: [], hud: [] };
    document.querySelectorAll('#pad [data-ctl]').forEach(e => out.pad.push(box(e, e.getAttribute('data-ctl'))));
    ['top', 'stats', 'speedo'].forEach(id => { const e = document.getElementById(id); if (e) out.hud.push(box(e, 'hud:' + id)); });
    out.engineControlsHidden = getComputedStyle(document.getElementById('controls')).display;
    return out;
  });
  const overlaps = [];
  for (const a of geo.pad) for (const c of [...geo.pad, ...geo.hud]) {
    if (a === c) continue;
    const ox = Math.max(0, Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x));
    const oy = Math.max(0, Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y));
    if (ox > 0.5 && oy > 0.5) overlaps.push({ a: a.id, b: c.id, px: Math.round(ox * oy) });
  }

  const idle = await st();
  // gas 6s
  let c = await center('gas');
  await send('touchStart', [{ x: c.x, y: c.y, id: 1, force: 1 }]);
  await sleep(6000);
  const gasHeld = await st();
  await send('touchEnd', []);
  await sleep(800);
  const gasReleased = await st();
  await p.screenshot({ path: OUT + '/ct4-real-390-driving.png' });

  // steer while rolling: gas + left together, 4s
  const g2 = await center('gas'), l2 = await center('left');
  await send('touchStart', [{ x: g2.x, y: g2.y, id: 1, force: 1 }]);
  await sleep(150);
  await send('touchStart', [{ x: g2.x, y: g2.y, id: 1, force: 1 }, { x: l2.x, y: l2.y, id: 2, force: 1 }]);
  await sleep(4000);
  const steerHeld = await st();
  const multi = await p.evaluate(() => ({
    gas: window.CT4.controls.state.gas, steer: +window.CT4.controls.state.steer.toFixed(2),
    engineGas: document.getElementById('bg').classList.contains('on'),
    engineLeft: document.getElementById('bl').classList.contains('on')
  }));
  await send('touchEnd', []);
  await sleep(1200);
  const steerReleased = await st();
  const cleared = await p.evaluate(() => ({
    gas: window.CT4.controls.state.gas, steer: window.CT4.controls.state.steer,
    engineGas: document.getElementById('bg').classList.contains('on'),
    engineLeft: document.getElementById('bl').classList.contains('on'),
    engineBrake: document.getElementById('bb').classList.contains('on')
  }));

  // brake 3s
  c = await center('brake');
  await send('touchStart', [{ x: c.x, y: c.y, id: 1, force: 1 }]);
  await sleep(3000);
  const brakeHeld = await st();
  await send('touchEnd', []);
  await sleep(600);

  // handbrake
  c = await center('hand');
  await send('touchStart', [{ x: c.x, y: c.y, id: 1, force: 1 }]);
  await sleep(2000);
  const handHeld = await st();
  await send('touchEnd', []);
  await sleep(600);

  // camera
  const camBefore = (await st()).cam;
  c = await center('camera');
  await send('touchStart', [{ x: c.x, y: c.y, id: 1, force: 1 }]);
  await sleep(150);
  await send('touchEnd', []);
  await sleep(1500);
  const camAfter1 = (await st()).cam;
  await send('touchStart', [{ x: c.x, y: c.y, id: 1, force: 1 }]);
  await sleep(150);
  await send('touchEnd', []);
  await sleep(1500);
  const camAfter2 = (await st()).cam;

  const fps = await p.evaluate(() => new Promise(res => {
    let n = 0; const t0 = performance.now();
    (function f() { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(+(n / ((performance.now() - t0) / 1000)).toFixed(1)); })();
  }));

  await p.screenshot({ path: OUT + '/ct4-real-390.png' });
  await p.evaluate(() => {
    document.querySelectorAll('#pad [data-ctl]').forEach(e => {
      const r = e.getBoundingClientRect();
      const id = e.getAttribute('data-ctl');
      const box = document.createElement('div');
      box.style.cssText = 'position:absolute;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;border:2px solid #ff2d2d;border-radius:8px;pointer-events:none;z-index:99';
      const lab = document.createElement('div');
      lab.textContent = id + ' ' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + '×' + Math.round(r.height);
      lab.style.cssText = 'position:absolute;left:' + Math.max(0, r.left - 2) + 'px;top:' + Math.max(0, r.top - 13) + 'px;font:600 10px/1.2 system-ui;color:#fff;background:#c00;padding:1px 4px;border-radius:3px;white-space:nowrap;z-index:100;pointer-events:none';
      document.body.appendChild(box); document.body.appendChild(lab);
    });
  });
  await p.screenshot({ path: OUT + '/ct4-real-390-labelled.png' });

  console.log(JSON.stringify({
    viewport: [geo.vw, geo.vh, geo.dpr],
    pad: geo.pad, hud: geo.hud, engineControlsHidden: geo.engineControlsHidden,
    overlaps, tooSmall: geo.pad.filter(r => r.w < 52 || r.h < 52).map(r => r.id),
    offscreen: geo.pad.filter(r => r.x < 0 || r.y < 0 || r.x + r.w > geo.vw + .5 || r.y + r.h > geo.vh + .5).map(r => r.id),
    qTest, idle, gasHeld, gasReleased, steerHeld, multi, steerReleased, cleared, brakeHeld, handHeld,
    camBefore, camAfter1, camAfter2, fps, pageErrors: errs.slice(0, 5)
  }, null, 1));
  await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
