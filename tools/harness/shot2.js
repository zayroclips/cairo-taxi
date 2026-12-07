// Cairo Taxi render harness: static server + headless chrome + N named shots from one page session
// usage: node shot2.js <jobs.json> [--w 1280] [--h 720] [--port 8126] [--root DIR]
const http = require('http'), fs = require('fs'), path = require('path'), puppeteer = require('puppeteer-core');

const argv = process.argv.slice(2);
const jobsFile = argv[0];
const opt = {};
for (let i = 1; i < argv.length; i += 2) opt[argv[i].replace(/^--/, '')] = argv[i + 1];
const W = +(opt.w || 1280), H = +(opt.h || 720), PORT = +(opt.port || 8126);
const ROOT = opt.root || '/downloads/ct/premium';
const OUT = opt.out || '/downloads/shots';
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
  const jobs = jobsFile.endsWith('.js') ? require(path.resolve(jobsFile)) : JSON.parse(fs.readFileSync(jobsFile, 'utf8'));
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
  page.on('console', m => { const t = m.type(); if (t === 'error' || t === 'warning') logs.push(t + ': ' + m.text().slice(0, 400)); });
  page.on('pageerror', e => errs.push(String(e && e.message || e).slice(0, 500)));
  page.on('requestfailed', r => failed.push(r.url().slice(-90) + ' ' + (r.failure() && r.failure().errorText)));

  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  let booted = false;
  try {
    await page.waitForFunction(() => {
      const b = document.getElementById('boot');
      return window.CT && CT.world && CT.world.renderer && b && b.classList.contains('hidden');
    }, { timeout: +(opt.boot || 240000), polling: 500 });
    booted = true;
  } catch (e) { }
  fs.mkdirSync(OUT, { recursive: true });
  const results = [];
  for (const job of jobs) {
    let r;
    try { r = await page.evaluate(new Function('return (async () => {' + job.js + '})()')); }
    catch (e) { r = { error: String(e.message || e).slice(0, 700) }; }
    const file = path.join(OUT, job.name + '.png');
    await page.screenshot({ path: file, type: 'png' });
    results.push({ name: job.name, file, result: r });
  }
  console.log(JSON.stringify({ booted, ms: Date.now() - t0, results, pageErrors: errs, console: logs.slice(0, 25), failed }, null, 1));
  await browser.close(); server.close();
})().catch(e => { console.error('HARNESS FAIL', e); process.exit(1); });
