// Cairo Taxi render harness: static server + headless chrome + setup script + screenshot
// usage: node shot.js <setup.js> <out.png> [--w 1280] [--h 720] [--port 8126] [--boot 180000]
const http = require('http'), fs = require('fs'), path = require('path'), puppeteer = require('puppeteer-core');

const argv = process.argv.slice(2);
const setupFile = argv[0], out = argv[1];
const opt = {};
for (let i = 2; i < argv.length; i += 2) opt[argv[i].replace(/^--/, '')] = argv[i + 1];
const W = +(opt.w || 1280), H = +(opt.h || 720), PORT = +(opt.port || 8126);
const ROOT = opt.root || '/downloads/ct/premium';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.jpg': 'image/jpeg', '.bin': 'application/octet-stream', '.wasm': 'application/wasm' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, b) => {
    if (e) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(b);
  });
});

(async () => {
  await new Promise(r => server.listen(PORT, r));
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader', '--disable-gpu-sandbox', `--window-size=${W},${H}`, '--hide-scrollbars', '--mute-audio']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  const errs = [], logs = [], failed = [];
  page.on('console', m => { const t = m.type(); if (t === 'error' || t === 'warning') logs.push(t + ': ' + m.text().slice(0, 300)); });
  page.on('pageerror', e => errs.push(String(e && e.message || e).slice(0, 400)));
  page.on('requestfailed', r => failed.push(r.url().slice(-80) + ' ' + (r.failure() && r.failure().errorText)));

  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  // boot: wait until the boot overlay is hidden (world build)
  let booted = false;
  try {
    await page.waitForFunction(() => {
      const b = document.getElementById('boot');
      return window.CT && CT.world && CT.world.renderer && b && b.classList.contains('hidden');
    }, { timeout: +(opt.boot || 240000), polling: 500 });
    booted = true;
  } catch (e) { }
  const setup = fs.readFileSync(setupFile, 'utf8');
  let result;
  try {
    result = await page.evaluate(new Function('return (async () => {' + setup + '})()'));
  } catch (e) { result = { setupError: String(e.message || e).slice(0, 600) }; }
  await page.screenshot({ path: out, type: 'png' });
  const ms = Date.now() - t0;
  console.log(JSON.stringify({ out, booted, ms, result, pageErrors: errs, console: logs.slice(0, 20), failed }, null, 1));
  await browser.close(); server.close();
})().catch(e => { console.error('HARNESS FAIL', e); process.exit(1); });
