// واجهة عربية RTL + مستويات الجودة + قياس الأداء
import { PRESETS, isPhone } from './quality.js';
import { streetAt } from './city.js';

export function createHUD(opts) {
  const qgrp = document.getElementById('qgrp');
  const tgrp = document.getElementById('tgrp');
  const kmh = document.getElementById('kmh');
  const stats = document.getElementById('stats');
  const streetAr = document.querySelector('#street .ar');
  const streetEn = document.querySelector('#street .en');
  // على التليفون «موبايل» هو المستوى المتاح؛ «متوسط» بيتشال عشان ميزانية الـdraws
  const order = isPhone() ? ['ultra', 'high', 'mobile'] : ['ultra', 'high', 'medium', 'mobile'];
  const qButtons = {};
  for (const k of order) {
    const b = document.createElement('button');
    b.textContent = PRESETS[k].label;
    b.onclick = () => opts.onQuality(k);
    qgrp.appendChild(b); qButtons[k] = b;
  }
  const tods = [['morning', 'صباح'], ['sunset', 'غروب'], ['night', 'ليل']];
  const tButtons = {};
  for (const [k, label] of tods) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => opts.onTime(k);
    tgrp.appendChild(b); tButtons[k] = b;
  }
  const setActive = (obj, key) => { for (const k in obj) obj[k].classList.toggle('act', k === key); };
  let lastStreet = '';
  let acc = 0, frames = 0, fps = 0, dc = 0, lastDC = 0, lastNow = 0;
  return {
    setQuality(k) { setActive(qButtons, k); },
    setTime(k) { setActive(tButtons, k); },
    update(dt, taxi, engine) {
      frames++;
      // بنقيس بالوقت الحقيقي مش بدلتا المحرك، عشان القياس يشتغل في أي وضع تشغيل
      const nowMs = performance.now();
      if (lastNow) acc += (nowMs - lastNow) / 1000; else acc += dt;
      lastNow = nowMs;
      const eng0 = taxi.scene.getEngine();
      if (acc > 0.5) {
        fps = Math.round(frames / acc);
        // _drawCalls.current تراكمي، فبنقيس الفرق على عدد الفريمات في النافذة
        const cur = (eng0._drawCalls && eng0._drawCalls.current) || 0;
        if (lastDC) dc = frames ? Math.round((cur - lastDC) / frames) : 0;
        lastDC = cur;
        frames = 0; acc = 0;
      }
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
      stats.textContent = fps + ' FPS\n' + dc + ' dc\n' + am.length + ' mesh\n' + Math.round(tri) + ' tri\n' + c.width + 'x' + c.height;
    }
  };
}
