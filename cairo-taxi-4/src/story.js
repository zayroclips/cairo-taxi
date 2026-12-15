import { saveKey } from './qa-mode.js';
// القصة: شباتر بحوارات وأهداف — المحتوى منقول من 3.1.0 (story-data.js)
import { CHAPTERS } from './story-data.js';
import { t as tr, isEn } from './i18n.js';

const KEY = 'cairo-taxi4.story.v1';

export function createStory(scene, taxi, hud, jobs) {
  const box = document.getElementById('dlg');
  const who = box && box.querySelector('.who');
  const txt = box && box.querySelector('.txt');
  let lines = [], i = 0, after = null, busy = false;
  const read = () => { try { const v = JSON.parse(localStorage.getItem(saveKey(KEY)) || 'null'); return v && typeof v.ch === 'number' ? v : { ch: 0, m: 0 }; } catch (e) { return { ch: 0, m: 0 }; } };
  const write = (v) => { try { localStorage.setItem(saveKey(KEY), JSON.stringify(v)); } catch (e) {} };
  let prog = read();

  function playLines(arr, done) {
    if (!box || !arr || !arr.length) { if (done) done(); return; }
    lines = arr.slice(); i = 0; after = done || null; busy = true;
    box.hidden = false; show();
  }
  function show() {
    const l = lines[i];
    // كل نص الستوري بيعدي على القاموس — كان بيتكتب عربي على طول فبيظهر عربي في الواجهة الإنجليزية
    if (who) who.textContent = tr(l.who) + (l.role ? ' · ' + tr(l.role) : '');
    if (txt) txt.textContent = tr(l.text);
  }
  function next() {
    i++;
    if (i >= lines.length) {
      box.hidden = true; busy = false;
      const f = after; after = null;
      if (f) f();
    } else show();
  }
  if (box) box.addEventListener('click', () => { if (busy) next(); });

  function startMission() {
    const ch = CHAPTERS[prog.ch];
    if (!ch) return;
    const m = ch.missions[prog.m];
    if (!m) return;
    const kind = m.type === 'chase' ? 'chase' : (m.type === 'timed' ? 'timed' : 'ride');
    jobs.startMission({
      kind,
      pickLabel: m.client ? (isEn() ? 'Fare · ' + tr(m.client) : 'راكب ' + m.client) : tr('الراكب'),
      place: tr(m.destination || 'وسط البلد'),
      cash: (m.payout && m.payout.cash) || 60,
      onEnd: () => { playLines(m.lines || [], advance); }
    });
  }

  function advance() {
    const ch = CHAPTERS[prog.ch];
    prog.m++;
    if (prog.m >= (ch.missions || []).length) {
      const outro = ch.outro || [];
      if (ch.reward && jobs.addMoney) jobs.addMoney(ch.reward.cash || 0);
      prog.ch++; prog.m = 0; write(prog);
      if (prog.ch < CHAPTERS.length) {
        playLines(outro.concat(CHAPTERS[prog.ch].intro || []), startMission);
      } else {
        playLines(outro, () => {});
      }
    } else {
      write(prog);
      startMission();
    }
  }

  function startNext() {
    const ch = CHAPTERS[prog.ch];
    if (!ch) { playLines([{ who: 'عم صابر', role: 'اللاسلكي', text: 'خلصت القصة كلها يا كابتن. الشارع مفتوح ليك.' }], null); return; }
    if (prog.m === 0) playLines(ch.intro || [], startMission);
    else startMission();
  }

  return {
    startNext,
    close() { if (box) box.hidden = true; busy = false; after = null; lines = []; },
    busy: () => busy,
    progress: () => ({ ch: prog.ch, m: prog.m, total: CHAPTERS.length })
  };
}
