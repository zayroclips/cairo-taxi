// واجهة عربية RTL + مستويات الجودة + قياس الأداء
import { PRESETS, isPhone } from './quality.js';
import { streetAt } from './city.js';

export function createHUD(opts) {
  const qgrp = document.getElementById('qgrp');
  const tgrp = document.getElementById('tgrp');
  const kmh = document.getElementById('kmh');
  const stats = document.getElementById('stats');
  const perf = opts.perf || { draws: 0, max: 0 };
  const streetAr = document.querySelector('#street .ar');
  const streetEn = document.querySelector('#street .en');
  const jobEl = document.querySelector('#job .ar');
  const cashEl = document.getElementById('cash');
  const fuelBar = document.getElementById('fuelbar');
  const dmgBar = document.getElementById('dmgbar');
  const comboChip = document.getElementById('combochip');
  // على التليفون «موبايل» هو المستوى المتاح؛ «متوسط» بيتشال عشان ميزانية الـdraws
  const order = isPhone() ? ['mobile'] : ['ultra', 'high', 'medium', 'mobile'];
  const qButtons = {};
  for (const k of order) {
    const b = document.createElement('button');
    b.textContent = PRESETS[k].label;
    b.onclick = () => opts.onQuality(k);
    qgrp.appendChild(b); qButtons[k] = b;
  }
  const sgrp = document.getElementById('sgrp');
  let muteBtn = null;
  if (sgrp && opts.onMute) {
    muteBtn = document.createElement('button');
    muteBtn.textContent = 'صوت';
    muteBtn.onclick = () => { opts.onMute(); muteBtn.classList.toggle('act'); };
    sgrp.appendChild(muteBtn);
  }
  if (sgrp && opts.onRadio) {
    const brad = document.createElement('button');
    brad.textContent = 'راديو';
    brad.onclick = () => { const n = opts.onRadio(); if (n) brad.title = n; };
    sgrp.appendChild(brad);
  }
  if (sgrp && opts.onPause) {
    const bp = document.createElement('button');
    bp.textContent = '☰';
    bp.onclick = () => opts.onPause();
    sgrp.appendChild(bp);
  }
  if (sgrp && opts.onChallenges) {
    const bc = document.createElement('button');
    bc.textContent = 'تحديات';
    bc.onclick = () => opts.onChallenges();
    sgrp.appendChild(bc);
  }
  if (sgrp && opts.onRace) {
    const br = document.createElement('button');
    br.textContent = 'سباق';
    br.onclick = () => opts.onRace();
    sgrp.appendChild(br);
  }
  if (sgrp && opts.onGarage) {
    const bg = document.createElement('button');
    bg.textContent = 'جراج';
    bg.onclick = () => opts.onGarage();
    sgrp.appendChild(bg);
  }
  if (sgrp && opts.onStory) {
    const b = document.createElement('button');
    b.textContent = 'القصة';
    b.onclick = () => opts.onStory();
    sgrp.appendChild(b);
  }
  const tods = [['morning', 'صباح'], ['noon', 'ظهر'], ['sunset', 'غروب'], ['dusk', 'مغرب'], ['night', 'ليل']];
  const tButtons = {};
  for (const [k, label] of tods) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => opts.onTime(k);
    tgrp.appendChild(b); tButtons[k] = b;
  }
  // شريحة الساعة والجو: بتتحوّل لزر «حي» يرجّع دورة الوقت الطبيعية
  let wxChip = null;
  if (tgrp) {
    wxChip = document.createElement('button');
    wxChip.id = 'wxchip';
    wxChip.textContent = 'حي';
    wxChip.onclick = () => { if (opts.onLive) opts.onLive(); };
    tgrp.appendChild(wxChip);
  }
  const WXAR = { clear: 'صافي', haze: 'غبار', rain: 'مطر', storm: 'عاصفة' };
  let lastWx = '';
  // تلميحات أول مرة: بتظهر مرة واحدة في عمر اللعبة وبتتخزن في localStorage
  const HKEY = 'ct4.hints';
  let hints = (() => { try { return JSON.parse(localStorage.getItem(HKEY) || '{}') || {}; } catch (e) { return {}; } })();
  let toastEl = null, toastTimer = 0;
  function showToast(txt, ms) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'ct4toast';
      toastEl.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:186px;max-width:84vw;padding:10px 16px;' +
        'border-radius:14px;background:rgba(12,18,28,.93);color:#eaf1f8;font:600 14px/1.5 Cairo,system-ui,sans-serif;' +
        'text-align:center;z-index:40;box-shadow:0 6px 22px rgba(0,0,0,.45);opacity:0;transition:opacity .25s;pointer-events:none;direction:rtl';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = txt;
    toastEl.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.style.opacity = '0'; }, ms || 3600);
  }
  const setActive = (obj, key) => { for (const k in obj) obj[k].classList.toggle('act', k === key); };
  let lastStreet = '';
  let acc = 0, frames = 0, fps = 0, dc = 0, lastNow = 0;
  const samples = [];
  return {
    setQuality(k) { setActive(qButtons, k); },
    setJob(t) { if (jobEl && jobEl.textContent !== t) jobEl.textContent = t; },
    setCash(n) { if (cashEl) cashEl.textContent = n + ' ج.م'; },
    setEco(o) {
      if (fuelBar) {
        fuelBar.style.width = Math.max(0, Math.min(100, o.fuel)) + '%';
        fuelBar.parentNode.classList.toggle('low', o.fuel < 20);
      }
      if (dmgBar) {
        dmgBar.style.width = Math.max(0, Math.min(100, o.dmg * 100)) + '%';
        dmgBar.parentNode.classList.toggle('low', o.dmg > 0.6);
      }
      if (comboChip) {
        if (o.combo > 1) { comboChip.hidden = false; comboChip.textContent = 'كومبو ×' + o.combo; }
        else comboChip.hidden = true;
      }
    },
    setTime(k) { setActive(tButtons, k); if (wxChip) wxChip.classList.remove('act'); },
    hint(key, txt, ms) {
      if (hints[key]) return false;
      hints[key] = 1;
      try { localStorage.setItem(HKEY, JSON.stringify(hints)); } catch (e) {}
      showToast(txt, ms); return true;
    },
    toast(txt, ms) { showToast(txt, ms); },
    setWeather(w) {
      if (!wxChip || !w) return;
      const hh = Math.floor(w.hour), mm = Math.floor((w.hour - hh) * 60);
      const txt = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm + ' · ' + (WXAR[w.kind] || 'صافي');
      if (txt !== lastWx) { wxChip.textContent = txt; lastWx = txt; }
      wxChip.classList.toggle('act', w.mode === 'live');
    },
    update(dt, taxi, engine) {
      frames++;
      // بنقيس بالوقت الحقيقي مش بدلتا المحرك، عشان القياس يشتغل في أي وضع تشغيل
      const nowMs = performance.now();
      if (!lastNow) lastNow = nowMs;
      const delta = (nowMs - lastNow) / 1000;
      lastNow = nowMs;
      if (delta > 0 && delta < 5) { samples.push(delta); if (samples.length > 40) samples.shift(); }
      acc += delta > 0 ? delta : 0;
      dc = perf.draws;
      if (acc > 0.5) {
        let sum = 0;
        for (const d of samples) sum += d;
        fps = sum > 0 ? samples.length / sum : 0;
        frames = 0; acc = 0;
      }
      const fpsTxt = fps >= 10 ? String(Math.round(fps)) : (fps > 0 ? fps.toFixed(1) : '--');
      kmh.textContent = Math.round(Math.abs(taxi.speed) * 3.6);
      const s = streetAt(taxi.root.position.x, taxi.root.position.z);
      if (s.id !== lastStreet) {
        lastStreet = s.id;
        streetAr.textContent = s.ar; streetEn.textContent = s.en;
      }
      const c = engine.getRenderingCanvas();
      const am = taxi.scene.getActiveMeshes();
      let tri = 0;
      for (let i = 0; i < am.length; i++) { const me = am.data[i]; if (me) tri += me.getTotalIndices() / 3; }
      stats.textContent = fpsTxt + ' FPS\n' + dc + ' dc (max ' + perf.max + ')\n' + am.length + ' mesh\n' + Math.round(tri) + ' tri\n' + c.width + 'x' + c.height;
    }
  };
}
