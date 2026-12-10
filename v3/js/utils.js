/* أدوات مساعدة عامة | General helpers */
window.CT = window.CT || {};
CT.TAU = Math.PI * 2;
CT.U = {
  clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
  lerp(a, b, t) { return a + (b - a) * t; },
  /** فرق الزوايا (من -π إلى π) */
  angDiff(a, b) { return Math.atan2(Math.sin(a - b), Math.cos(a - b)); },
  pick(arr, rnd) { return arr[Math.floor((rnd || Math.random)() * arr.length)]; },
  /** مولّد أرقام عشوائية ثابت (نفس الخريطة كل مرة) */
  rng(seed) {
    let t = seed >>> 0;
    return function () {
      t += 0x6D2B79F5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  },
  /** أقرب نقطة على قطعة مستقيمة، مع الجهة (+1 يمين / -1 يسار) */
  seg(px, pz, x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz || 1;
    let t = ((px - x1) * dx + (pz - z1) * dz) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const cx = x1 + dx * t, cz = z1 + dz * t, ex = px - cx, ez = pz - cz;
    return { d: Math.hypot(ex, ez), t, x: cx, z: cz, side: (ex * -dz + ez * dx) >= 0 ? 1 : -1 };
  },
  /** تقاطع صندوقين دوّارين (SAT) — أدق من دايرة حوالين العربية */
  obb(a, b) {
    const axes = [];
    for (const o of [a, b]) { const s = Math.sin(o.h), c = Math.cos(o.h); axes.push([s, -c], [c, s]); }
    for (const v of axes) {
      const pr = o => {
        const s = Math.sin(o.h), c = Math.cos(o.h);
        const cen = o.x * v[0] + o.z * v[1];
        const rad = Math.abs(v[0] * s + v[1] * -c) * (o.L || 4.5) / 2 + Math.abs(v[0] * c + v[1] * s) * (o.W || 1.8) / 2;
        return [cen - rad, cen + rad];
      };
      const p = pr(a), q = pr(b);
      if (p[1] < q[0] || q[1] < p[0]) return false;
    }
    return true;
  },
  fmtMoney(n) { return Math.round(n).toLocaleString('en-US'); }
};
