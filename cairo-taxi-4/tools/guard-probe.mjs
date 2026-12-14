// ct4 publish guard: يفتح اللينك الحقيقي ويتأكد إن الصفحة فيها اللعبة فعلاً (مش 200 وصفحة فاضية)
import { spawn } from 'child_process';
const url = process.argv[2], tag = process.argv[3], port = 16100 + Math.floor(Math.random() * 400);
const chrome = spawn('google-chrome', ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=/tmp/cdpg-' + port, '--no-sandbox', '--disable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=390,844', '--no-first-run', '--disable-dev-shm-usage', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = (m) => { console.log('PROBE_FAIL ' + m); chrome.kill('SIGKILL'); process.exit(1); };
setTimeout(() => fail('timeout'), 45000);
let tg = null;
for (let i = 0; i < 60; i++) { try { const j = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); tg = j.find(t => t.type === 'page'); if (tg && tg.webSocketDebuggerUrl) break; } catch (e) { } await sleep(200); }
if (!tg) fail('no target');
const ws = new WebSocket(tg.webSocketDebuggerUrl); let id = 0; const pend = new Map();
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
const send = (m, p) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p || {} })); });
const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); return r.result && r.result.result ? r.result.result.value : null; };
await new Promise(r => ws.addEventListener('open', r));
await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate', { url });
await sleep(9000);
const s = await ev("(()=>({ct4:!!window.__ct4, job:!!document.getElementById('job'), hud:!!document.getElementById('raceTime'), html:document.documentElement.getAttribute('data-build'), txt:(document.body.innerText||'').replace(/\\s+/g,' ').slice(0,40)}))()");
console.log('PROBE=' + JSON.stringify(s));
if (!s || !s.job) fail('صفحة اللعبة مش موجودة (مفيش #job) — يمكن صفحة ريدايركت أو صفحة فاضية');
if (s.html !== tag) fail('data-build=' + s.html + ' مش ' + tag);
console.log('PROBE_PASS ' + tag);
ws.close(); chrome.kill('SIGKILL'); process.exit(0);
