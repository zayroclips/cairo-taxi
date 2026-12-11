// خريطة مصغّرة: الشوارع والتقاطعات + العربية واتجاهها + الهدف + محطات البنزين
// بتتفتح كبيرة بـM أو بزرار على الشاشة. الرسم كله 2D على كانفس، بيتحدث 8 مرات في الثانية.
import { STREETS, AREA, SQUARE, streetAt } from './city.js';

export function createMinimap(opts) {
  const { taxi, jobs, eco } = opts;
  const cv = document.createElement('canvas');
  cv.id = 'ct4map';
  const g = cv.getContext('2d');
  let big = false, lastDraw = 0, dpr = 1;
  const MAP_TOP = 62;   // تحت سهم اتجاه الهدف اللي في الركن الشمال

  cv.style.cssText = 'position:fixed;left:10px;top:258px;z-index:22;border-radius:12px;' +
    'background:rgba(6,14,20,.97);border:1px solid rgba(120,190,255,.28);box-shadow:0 6px 18px rgba(0,0,0,.4);' +
    'pointer-events:none;transition:width .18s,height .18s,top .18s,right .18s';
  document.body.appendChild(cv);

  // زرار الفتح/القفل: جوّه لوحة الأزرار تحت (مش عايم فوق الخريطة أو على العدّاد)
  const btn = document.createElement('button');
  btn.id = 'ct4mapbtn';
  btn.className = 'k wide';
  btn.textContent = 'خريطة';
  const padHost = document.querySelector('#controls .pad.right');
  if (padHost) padHost.appendChild(btn); else document.body.appendChild(btn);
  btn.onclick = () => toggle();

  // خلفية شفافة: أي لمسة برّه لوحة الخريطة بتقفلها (جرجس كان بيتحبس في الخريطة على الموبايل)
  const back = document.createElement('div');
  back.id = 'ct4mapback';
  back.style.cssText = 'position:fixed;inset:0;z-index:21;background:rgba(0,0,0,.35);display:none';
  back.onclick = () => { if (big) toggle(false); };
  document.body.appendChild(back);

  // X واضح فوق يمين لوحة الخريطة الكبيرة
  const closeX = document.createElement('button');
  closeX.id = 'ct4mapx';
  closeX.textContent = '✕';
  closeX.setAttribute('aria-label', 'قفل الخريطة');
  closeX.style.cssText = 'position:fixed;z-index:24;display:none;width:46px;height:46px;border-radius:50%;' +
    'background:rgba(20,26,34,.96);border:2px solid rgba(255,255,255,.55);color:#fff;font:700 22px system-ui;' +
    'line-height:1;box-shadow:0 4px 14px rgba(0,0,0,.5);cursor:pointer';
  closeX.onclick = () => toggle(false);
  document.body.appendChild(closeX);

  function sizeFor() {
    const vw = Math.min(window.innerWidth, window.innerHeight);
    const s = big ? Math.round(vw * 0.96) : (window.innerWidth < 520 ? 116 : 150);
    return s;
  }

  function resize() {
    const s = sizeFor();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(s * dpr); cv.height = Math.round(s * dpr);
    cv.style.width = s + 'px'; cv.style.height = s + 'px';
    if (big) {
      const vw = Math.min(window.innerWidth, window.innerHeight);
      const top = Math.max(8, Math.round((window.innerHeight - s) / 2));
      const left = Math.max(8, Math.round((window.innerWidth - s) / 2));
      cv.style.top = top + 'px';
      cv.style.left = left + 'px';
      cv.style.pointerEvents = 'auto';       // اللمس على اللوحة نفسها ميقفلش
      btn.textContent = 'قفل الخريطة';
      back.style.display = 'block';
      closeX.style.display = 'block';
      closeX.style.top = (top + 8) + 'px';
      closeX.style.left = Math.min(window.innerWidth - 56, left + s - 54) + 'px';
    } else {
      cv.style.pointerEvents = 'none';
      back.style.display = 'none';
      closeX.style.display = 'none';
      cv.style.top = MAP_TOP + 'px';
      cv.style.left = '10px';
      btn.textContent = 'خريطة';
    }
  }

  function toggle(v) {
    big = typeof v === 'boolean' ? v : !big;
    resize();
    draw(true);
    // اللعبة بتوقف وهي مفتوحة، وبتكمل لما تتقفل
    if (opts.onOpen) opts.onOpen(big);
    return big;
  }

  // حدود العالم → إحداثيات الكانفس
  let sx = 1, sz = 1, ox = 0, oz = 0, W = 0, H = 0;
  function fit() {
    W = cv.width; H = cv.height;
    const pad = big ? 20 * dpr : 3 * dpr;
    // صغير: نافذة حوالي العربية (~190م) — كبير: البلد كلها
    const span = big ? Math.max(AREA.x1 - AREA.x0, AREA.z1 - AREA.z0) : 190;
    const k = Math.min((W - pad * 2) / span, (H - pad * 2) / span);
    const p = taxi.root.position;
    const cx = big ? (AREA.x0 + AREA.x1) / 2 : p.x;
    const cz = big ? (AREA.z0 + AREA.z1) / 2 : p.z;
    sx = k; sz = k;
    ox = W / 2 - cx * k;
    oz = H / 2 - cz * k;
  }
  const px = (x) => ox + x * sx;
  const pz = (z) => oz + z * sz;

  function road(s, alpha) {
    const w = Math.max(2 * dpr, s.w * sx);
    g.fillStyle = 'rgba(150,175,195,' + alpha + ')';
    if (s.axis === 'z') g.fillRect(px(s.c) - w / 2, pz(s.from), w, (s.to - s.from) * sz);
    else g.fillRect(px(s.from), pz(s.c) - w / 2, (s.to - s.from) * sx, w);
  }

  function draw(force) {
    const now = performance.now();
    if (!force && now - lastDraw < 120) return;
    lastDraw = now;
    fit();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    // خلفية
    g.fillStyle = 'rgba(6,14,20,.9)';
    g.fillRect(0, 0, W, H);

    // ميدان التحرير
    // ميدان التحرير: إطار خفيف + تعبئة خفيفة جدًا (كان تعبئة .16 وبيبان كأنه مستطيل شارد)
    const sqx = px(SQUARE.x0), sqz = pz(SQUARE.z0);
    const sqw = (SQUARE.x1 - SQUARE.x0) * sx, sqh = (SQUARE.z1 - SQUARE.z0) * sz;
    g.strokeStyle = 'rgba(120,160,190,.3)';
    g.lineWidth = Math.max(1, 1.4 * dpr);
    g.strokeRect(sqx, sqz, sqw, sqh);
    if (big) {
      g.font = '700 ' + Math.round(11 * dpr) + 'px system-ui,Tahoma';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(4,11,17,.92)';
      g.strokeText('ميدان التحرير', sqx + sqw / 2, sqz + sqh / 2);
      g.fillStyle = 'rgba(200,220,235,.85)';
      g.fillText('ميدان التحرير', sqx + sqw / 2, sqz + sqh / 2);
    }

    // الشوارع
    for (const s of STREETS) road(s, 0.34);
    for (const s of STREETS) {
      g.fillStyle = 'rgba(190,215,235,.75)';
      const w = Math.max(1 * dpr, 1.6 * dpr);
      if (s.axis === 'z') g.fillRect(px(s.c) - w / 2, pz(s.from), w, (s.to - s.from) * sz);
      else g.fillRect(px(s.from), pz(s.c) - w / 2, (s.to - s.from) * sx, w);
    }

    // أسماء الشوارع (في الوضع الكبير بس عشان تبقى مقروءة)
    if (big) {
      g.font = '700 ' + Math.round((big ? 13 : 9) * dpr) + 'px system-ui,Tahoma';
      g.fillStyle = 'rgba(215,232,245,.9)';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.lineWidth = 3.4 * dpr;
      g.strokeStyle = 'rgba(4,11,17,.92)';
      for (const s of STREETS) {
        // شبكة كبيرة: الأسماء على الشوارع الرئيسية بس عشان تفضل مقروءة
        if (STREETS.length > 8 && !s.major) continue;
        if (s.axis === 'z') {
          g.save();
          g.translate(px(s.c) + 11 * dpr, pz(s.from + (s.to - s.from) * 0.3));
          g.rotate(-Math.PI / 2);
          g.strokeText(s.ar, 0, 0); g.fillText(s.ar, 0, 0);
          g.restore();
        } else {
          const tx = px(s.from + (s.to - s.from) * 0.72), tz = pz(s.c) - 9 * dpr;
          g.strokeText(s.ar, tx, tz); g.fillText(s.ar, tx, tz);
        }
      }
    }

    // محطات البنزين: علامة واضحة + سهم على الحرف لأقرب محطة لو بره الكادر
    if (eco && eco.stations && eco.stations.length) {
      const p0 = taxi.root.position;
      let nearI = 0, nearD = Infinity;
      for (let i = 0; i < eco.stations.length; i++) {
        const d = Math.hypot(eco.stations[i].x - p0.x, eco.stations[i].z - p0.z);
        if (d < nearD) { nearD = d; nearI = i; }
      }
      for (let i = 0; i < eco.stations.length; i++) {
        const st = eco.stations[i];
        const x = px(st.x), z = pz(st.z);
        const m = 10 * dpr;
        const off = x < m || x > W - m || z < m || z > H - m;
        if (off) {
          if (i !== nearI) continue;
          const ang = Math.atan2(st.x - p0.x, -(st.z - p0.z));
          const rx = W / 2 - m, rz = H / 2 - m;
          const ex = W / 2 + Math.sin(ang) * rx, ez = H / 2 - Math.cos(ang) * rz;
          g.save(); g.translate(ex, ez); g.rotate(ang);
          g.fillStyle = '#39d98a';
          g.beginPath(); g.moveTo(0, -7 * dpr); g.lineTo(6 * dpr, 5 * dpr); g.lineTo(-6 * dpr, 5 * dpr); g.closePath(); g.fill();
          g.restore();
          continue;
        }
        // شارة مربعة خضرا فيها «ب» + ماسورة بنزين صغيرة
        const r = (big ? 9 : 6.5) * dpr;
        g.fillStyle = '#39d98a';
        g.beginPath();
        if (g.roundRect) g.roundRect(x - r, z - r, r * 2, r * 2, r * 0.42);
        else g.rect(x - r, z - r, r * 2, r * 2);
        g.fill();
        g.fillStyle = '#04140c';
        g.font = '900 ' + Math.round(r * 1.5) + 'px system-ui,Tahoma';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('ب', x, z + 0.5 * dpr);
        if (big && i === nearI) {
          g.font = '700 ' + Math.round(9.5 * dpr) + 'px system-ui,Tahoma';
          g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(4,11,17,.92)';
          const ly = z + r + 11 * dpr;
          g.strokeText('محطة بنزين', x, ly);
          g.fillStyle = 'rgba(57,217,138,.98)';
          g.fillText('محطة بنزين', x, ly);
        }
      }
      // المسافة لأقرب محطة على الخريطة الكبيرة
      if (big && nearD < Infinity) {
        g.font = '700 ' + Math.round(12 * dpr) + 'px system-ui,Tahoma';
        g.fillStyle = 'rgba(57,217,138,.95)';
        g.textAlign = 'left'; g.textBaseline = 'top';
        g.fillText('أقرب محطة ' + Math.round(nearD) + ' م', 8 * dpr, 8 * dpr);
      }
    }

    // All six idle passengers have the same icon. Never promote one to a navigation arrow.
    const people=jobs?.waiting?.()||[];
    const placedPeople=[];
    for(const person of people){
      const m=(big?10:7)*dpr;
      const x=Math.min(W-m,Math.max(m,px(person.walk.x))), y=Math.min(H-m,Math.max(m,pz(person.walk.z)));
      const r=(big?5:3.7)*dpr, gap=r*2+3*dpr;
      let xx=x, yy=y;
      if(placedPeople.some(a=>Math.hypot(a[0]-xx,a[1]-yy)<gap)){
        for(let k=1;k<=12;k++){
          const candidates=[[x+gap*k,y],[x-gap*k,y],[x,y+gap*k],[x,y-gap*k]];
          const good=candidates.find(a=>a[0]>=m&&a[0]<=W-m&&a[1]>=m&&a[1]<=H-m&&placedPeople.every(b=>Math.hypot(a[0]-b[0],a[1]-b[1])>=gap));
          if(good){[xx,yy]=good;break;}
        }
      }
      placedPeople.push([xx,yy]);
      g.fillStyle='#f5df85';g.strokeStyle='#111923';g.lineWidth=1.4*dpr;
      g.beginPath();g.arc(xx,yy,r,0,Math.PI*2);g.fill();g.stroke();
    }
    // الهدف
    const goal = jobs && jobs.goal ? jobs.goal() : null;
    if (goal) {
      let x = px(goal.x), z = pz(goal.z);
      const m = 8 * dpr;
      if (x < m || x > W - m || z < m || z > H - m) {
        // برّه الكادر: نرسم سهم على الحرف في اتجاه الهدف
        const p0 = taxi.root.position;
        const ang = Math.atan2(goal.x - p0.x, -(goal.z - p0.z));
        const rx = W / 2 - m, rz = H / 2 - m;
        const ex = W / 2 + Math.sin(ang) * rx, ez = H / 2 - Math.cos(ang) * rz;
        g.save(); g.translate(ex, ez); g.rotate(ang);
        g.fillStyle = '#FFC800';
        g.beginPath(); g.moveTo(0, -6 * dpr); g.lineTo(5 * dpr, 4 * dpr); g.lineTo(-5 * dpr, 4 * dpr); g.closePath(); g.fill();
        g.restore();
        x = null;
      }
      if (x === null) { /* اتّرسم سهم الحرف */ } else {
      g.fillStyle = '#FFC800';
      g.beginPath();
      g.moveTo(x, z - 6 * dpr); g.lineTo(x + 5 * dpr, z); g.lineTo(x, z + 6 * dpr); g.lineTo(x - 5 * dpr, z);
      g.closePath(); g.fill();
      }
    }

    // العربية + اتجاهها
    const p = taxi.root.position;
    const q = taxi.root.rotationQuaternion;
    let yaw = taxi.root.rotation.y;
    if (q) yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z));
    const cx = px(p.x), cz = pz(p.z), s0 = (big ? 7 : 5) * dpr;
    g.save();
    g.translate(cx, cz);
    g.rotate(-yaw);
    g.fillStyle = '#ff5a3c';
    g.beginPath();
    g.moveTo(0, s0 * 1.2);
    g.lineTo(s0 * 0.8, -s0 * 0.9);
    g.lineTo(0, -s0 * 0.4);
    g.lineTo(-s0 * 0.8, -s0 * 0.9);
    g.closePath(); g.fill();
    g.restore();

    // الاسم الحالي في الوضع الكبير
    if (big) {
      const s = streetAt(p.x, p.z);
      g.fillStyle = 'rgba(6,14,20,.85)';
      g.fillRect(0, H - 20 * dpr, W, 20 * dpr);
      g.fillStyle = '#cfe6ff';
      g.font = '700 ' + Math.round((big ? 14 : 10) * dpr) + 'px system-ui,Tahoma';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText((s && s.ar) || '', W / 2, H - 10 * dpr);
    }
  }

  // إرشاد ناحية الهدف: على طول / لف يمين / لف شمال + اسم الشارع
  function guidance() {
    const goal = jobs && jobs.goal ? jobs.goal() : null;
    if (!goal) return '';
    const p = taxi.root.position;
    const dx = goal.x - p.x, dz = goal.z - p.z;
    // «وصلت» لازم تطابق شرط إتمام المشوار بالظبط: 4.5 م + وقوف.
    // قبل كده كانت بتقول وصلت على 7 م واللاعب لسه لازم يزحف جوه الحلقة
    const dd = Math.hypot(dx, dz);
    if (dd < 4.5) return Math.abs(taxi.speed) < 1.4 ? 'وصلت' : 'قف هنا';
    if (dd < 9) return 'قرّب جوّه الحلقة';
    const q = taxi.root.rotationQuaternion;
    const yaw = q ? Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)) : taxi.root.rotation.y;
    let diff = Math.atan2(dx, dz) - yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const st = streetAt(goal.x, goal.z);
    const nm = (st && st.ar) ? ' · ' + st.ar : '';
    if (Math.abs(diff) < 0.3) return 'على طول' + nm;
    return (diff > 0 ? 'لف يمين' : 'لف شمال') + nm;
  }

  addEventListener('resize', () => { resize(); draw(true); });
  resize();

  return {
    update: (dt) => draw(false),
    draw, toggle, guidance,
    isBig: () => big,
    streets: () => STREETS,
    el: cv
  };
}
