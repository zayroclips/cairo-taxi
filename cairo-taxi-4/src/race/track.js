/* b408 (خطة كلون — المرحلة ١، أول جزء): هندسة الحلبة. كل الدوال نقية وبتاخد الشبكة
   كوسيط، فتقدر تتختبر في Node من غير Babylon ولا محرك الفيزياء.
   الشبكة: { nodes:[{x,z}], edges:[[i,j]], spacing } — الحواف غير موجّهة. */
import { RACE_CFG } from './constants.js';

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dist(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }

/* شبكة من بيانات الشوارع نفسها: كل تقاطع بين شارعين متعامدين عقدة. */
export function graphFromStreets(streets) {
  const ns = streets.filter((s) => s.axis === 'z');
  const ew = streets.filter((s) => s.axis === 'x');
  const nodes = [], key = new Map(), edges = [];
  const add = (x, z) => {
    const k = x.toFixed(1) + '|' + z.toFixed(1);
    if (!key.has(k)) { key.set(k, nodes.length); nodes.push({ x, z }); }
    return key.get(k);
  };
  for (const a of ns) {
    const row = [];
    for (const b of ew) {
      const z = b.c, x = a.c;
      if (z < Math.min(a.from, a.to) || z > Math.max(a.from, a.to)) continue;
      if (x < Math.min(b.from, b.to) || x > Math.max(b.from, b.to)) continue;
      row.push({ z, i: add(x, z) });
    }
    row.sort((p, q) => p.z - q.z);
    for (let i = 1; i < row.length; i++) edges.push([row[i - 1].i, row[i].i]);
  }
  for (const b of ew) {
    const col = [];
    for (const a of ns) {
      const z = b.c, x = a.c;
      if (z < Math.min(a.from, a.to) || z > Math.max(a.from, a.to)) continue;
      if (x < Math.min(b.from, b.to) || x > Math.max(b.from, b.to)) continue;
      col.push({ x, i: add(x, z) });
    }
    col.sort((p, q) => p.x - q.x);
    for (let i = 1; i < col.length; i++) edges.push([col[i - 1].i, col[i].i]);
  }
  const adj = nodes.map(() => []);
  for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a); }
  const xs = [...new Set(nodes.map((n) => n.x))].sort((a, b) => a - b);
  const spacing = xs.length > 1 ? Math.round(xs[1] - xs[0]) : 90;
  return { nodes, edges, adj, spacing };
}

/* حلبة كاملة من شوارع اللعبة: حلقة عضوية + إعادة توزيع + بوابات. */
export function buildTrackFromStreets(streets, seed = 1) {
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const t0 = now();
  const graph = graphFromStreets(streets);
  let loop = findLoopWalk(graph, seed);
  if (!loop) loop = findLoop(graph, seed);
  if (!loop) return { ok: false, why: 'no-loop', graphNodes: graph.nodes.length };
  const pts = smoothLoop(loop);
  const gates = placeGates(pts);
  const ms = now() - t0;
  return { ok: true, seed, loop, pts, gates, length: Math.round(loopLength(pts)), selfIntersects: selfIntersects(loop), graphNodes: graph.nodes.length, ms: Math.round(ms * 10) / 10 };
}

export function loopLength(pts) {
  let L = 0;
  for (let i = 0; i < pts.length; i++) L += dist(pts[i], pts[(i + 1) % pts.length]);
  return L;
}

/* تقاطع قطعتين (بدون نقاط مشتركة طرفية) — للتحقق إن الحلقة مش بتقطع نفسها. */
function segCross(a, b, c, d) {
  const s = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
  const d1 = s(a, b, c), d2 = s(a, b, d), d3 = s(c, d, a), d4 = s(c, d, b);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}

export function selfIntersects(pts) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segCross(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return true;
    }
  }
  return false;
}

/* حلقة أولية: مستطيل على شبكة الشوارع بأبعاد بتطلع طولها في المدى المسموح.
   الحلقة العضوية (random walk على الـgraph) بتتبني فوقها في الخطوة الجاية. */
export function findLoop(graph, seed = 1) {
  const rnd = mulberry32(seed * 7919 + 13);
  const { minLen, maxLen } = RACE_CFG.track;
  const sp = graph.spacing || 90;
  const xs = [...new Set(graph.nodes.map((n) => n.x))].sort((a, b) => a - b);
  const zs = [...new Set(graph.nodes.map((n) => n.z))].sort((a, b) => a - b);
  const pairs = [];
  for (let k = Math.ceil(minLen / (2 * sp)); k <= Math.floor(maxLen / (2 * sp)); k++) {
    for (let a = 1; a < k; a++) pairs.push([a, k - a]);
  }
  for (let attempt = 0; attempt < 200; attempt++) {
    const [kx, kz] = pairs[Math.floor(rnd() * pairs.length)];
    const i0 = Math.floor(rnd() * Math.max(1, xs.length - kx));
    const j0 = Math.floor(rnd() * Math.max(1, zs.length - kz));
    const x0 = xs[i0], x1 = xs[Math.min(xs.length - 1, i0 + kx)];
    const z0 = zs[j0], z1 = zs[Math.min(zs.length - 1, j0 + kz)];
    if (x1 - x0 < kx * sp * 0.9 || z1 - z0 < kz * sp * 0.9) continue;
    const pts = [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
    const L = loopLength(pts);
    if (L < minLen || L > maxLen) continue;
    if (selfIntersects(pts)) continue;
    return pts;
  }
  return null;
}

/* حلقة عضوية: مشي عشوائي على الشبكة بلا تكرار عقدة، وبيرجع للبداية
   لما الطول يقع في المدى المسموح. بديل المستطيل. */
export function findLoopWalk(graph, seed = 1) {
  const { minLen, maxLen } = RACE_CFG.track;
  const rnd = mulberry32(seed * 104729 + 7);
  const { nodes, adj } = graph;
  const len = (a, b) => Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
  for (let attempt = 0; attempt < 4000; attempt++) {
    const start = Math.floor(rnd() * nodes.length);
    const path = [start], used = new Set([start]);
    let total = 0;
    while (path.length < 40) {
      const cur = path[path.length - 1];
      const opts = adj[cur].filter((n) => !used.has(n) || (n === start && path.length > 3));
      if (!opts.length) break;
      const next = opts[Math.floor(rnd() * opts.length)];
      const step = len(cur, next);
      if (next === start) {
        const total2 = total + step;
        if (total2 >= minLen && total2 <= maxLen) {
          const pts = path.map((i) => ({ x: nodes[i].x, z: nodes[i].z }));
          if (!selfIntersects(pts)) return pts;
        }
        break;
      }
      if (total + step > maxLen) break;
      path.push(next); used.add(next); total += step;
    }
  }
  return null;
}

/* إعادة توزيع الحلقة على مسافات متساوية (sampleStep) — نفس اللي الـspline محتاجه. */
export function smoothLoop(pts, step = RACE_CFG.track.sampleStep) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const d = dist(a, b), k = Math.max(1, Math.round(d / step));
    for (let s = 0; s < k; s++) {
      const t = s / k;
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    }
  }
  return out;
}

/* أقرب نقطة على الحلبة + المسافة على طولها + الإزاحة الجانبية + اتجاه السير. */
export function projectOnTrack(pts, p) {
  let best = { index: 0, along: 0, lateral: 0, tangent: { x: 0, z: 1 }, d2: Infinity };
  let acc = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const vx = b.x - a.x, vz = b.z - a.z;
    const len2 = vx * vx + vz * vz || 1;
    let t = ((p.x - a.x) * vx + (p.z - a.z) * vz) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = a.x + vx * t, cz = a.z + vz * t;
    const d2 = (p.x - cx) ** 2 + (p.z - cz) ** 2;
    if (d2 < best.d2) {
      const len = Math.sqrt(len2);
      best = { index: i, along: acc + len * t, lateral: Math.sign((p.x - cx) * vz - (p.z - cz) * vx) * Math.sqrt(d2), tangent: { x: vx / len, z: vz / len }, d2 };
    }
    acc += Math.sqrt(len2);
  }
  return best;
}

/* ٨ بوابات متباعدة بالتساوي (البوابة ٨ = خط البداية/النهاية). */
export function placeGates(pts, count = RACE_CFG.gateCount) {
  const L = loopLength(pts);
  let acc = 0, next = 0, gi = 0;
  const gates = [];
  for (let i = 0; i < pts.length && gi < count; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const seg = dist(a, b);
    while (gi < count && acc + seg >= next) {
      const t = seg > 0 ? (next - acc) / seg : 0;
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      const len = seg || 1;
      gates.push({ i: gi + 1, x, z, dx: (b.x - a.x) / len, dz: (b.z - a.z) / len, along: next, lapLength: L });
      gi++; next += L / count;
    }
    acc += seg;
  }
  return gates;
}
