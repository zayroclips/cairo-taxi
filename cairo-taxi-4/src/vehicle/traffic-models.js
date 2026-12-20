/**
 * Cairo Taxi 4.0 — عربيات المرور: موديلات مصرية low-poly حقيقية الشكل.
 *
 * كل موديل بيتولد مرة واحدة كـvertex data خام (positions + indices + لون كل قطعة)
 * من غير أي اعتماد على Babylon، فالعدّاد في Node (`tools/harness/cars-tris.mjs`)
 * بيقيس نفس الهندسة اللي بتترسم بالحرف.
 *
 * مجموعتين لكل موديل:
 *   paint — الأجزاء اللي بتاخد لون العربية (vertex color أبيض × instanceColor)
 *   trim  — الإزاز والعجل والفوانيس والكروم، ألوانها متخبزة في الڤيرتكس
 * موديل من غير أي جزء paint (التاكسي والميكروباص بلونهم المصري الثابت) بيتعمل
 * ميش واحد، فالموديل بياخد draw call واحد.
 *
 * إطار الإحداثيات: +y فوق، +z قدام العربية، +x شمال العربية، y = 0 هو الأسفلت.
 */

/* ------------------------------------------------------------------ */
/* أدوات هندسة خام                                                    */
/* ------------------------------------------------------------------ */

const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smooth = (t) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};

/**
 * حلقة مقطع عرضي زي عربية حقيقية: حرف عند خط الحزام (أعرض نقطة)، حيطة
 * شبه رأسية، وضهر بيتلم لجوه (tumblehome). ٦ نقط: تحت-يمين، كتف-يمين،
 * فوق-يمين، فوق-شمال، كتف-شمال، تحت-شمال.
 */
function ringPoints(s) {
  const hw = s.hw;
  const ys = s.y0 + (s.y1 - s.y0) * (s.ys === undefined ? 0.74 : s.ys);
  const topW = s.topW === undefined ? 0.955 : s.topW;
  const botW = s.botW === undefined ? 0.90 : s.botW;
  return [
    { x: hw * botW, y: s.y0 },
    { x: hw, y: ys },
    { x: hw * topW, y: s.y1 },
    { x: -hw * topW, y: s.y1 },
    { x: -hw, y: ys },
    { x: -hw * botW, y: s.y0 }
  ];
}

/** نصف عرض الحلقة عند ارتفاع y (لرسم الإزاز والشرايط على السطح) */
function ringHalfWidth(s, y) {
  const ys = s.y0 + (s.y1 - s.y0) * (s.ys === undefined ? 0.74 : s.ys);
  const topW = s.topW === undefined ? 0.955 : s.topW;
  const botW = s.botW === undefined ? 0.90 : s.botW;
  if (y <= ys) {
    const t = Math.max(0, Math.min(1, (y - s.y0) / Math.max(1e-4, ys - s.y0)));
    return s.hw * (botW + (1 - botW) * t);
  }
  const t = Math.max(0, Math.min(1, (y - ys) / Math.max(1e-4, s.y1 - ys)));
  return s.hw * (1 + (topW - 1) * t);
}

/** قيمة متدرجة بين محطتين للمقطع عند z معيّن */
function stationAt(stations, z) {
  if (z <= stations[0].z) return stations[0];
  const last = stations[stations.length - 1];
  if (z >= last.z) return last;
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i];
    const b = stations[i + 1];
    if (z >= a.z && z <= b.z) {
      const t = (z - a.z) / (b.z - a.z);
      const ys = (a.ys === undefined ? 0.74 : a.ys) + ((b.ys === undefined ? 0.74 : b.ys) - (a.ys === undefined ? 0.74 : a.ys)) * t;
      const topW = (a.topW === undefined ? 0.955 : a.topW) + ((b.topW === undefined ? 0.955 : b.topW) - (a.topW === undefined ? 0.955 : a.topW)) * t;
      const botW = (a.botW === undefined ? 0.90 : a.botW) + ((b.botW === undefined ? 0.90 : b.botW) - (a.botW === undefined ? 0.90 : a.botW)) * t;
      return {
        z,
        hw: a.hw + (b.hw - a.hw) * t,
        y0: a.y0 + (b.y0 - a.y0) * t,
        y1: a.y1 + (b.y1 - a.y1) * t,
        ys, topW, botW
      };
    }
  }
  return last;
}

/** نصف العرض على سطح الهيكل عند (z, y) */
function surfaceHalfWidth(stations, z, y) {
  return ringHalfWidth(stationAt(stations, z), y);
}

/** سطح الهيكل: سلسلة مقاطع بتتغطى بجلد واحد، مع غطاء عند الطرفين */
// b314: count = عدد نقط المقطع الواحد. ٦ = سداسي فبيبان «صندوق» من قريب.
// ١٠ بيدوّر الجسم من غير أي draw call زيادة (الموديل instance واحد).
function loft(stations, count, capStart = true, capEnd = true) {
  const rings = stations.map((s) => ringPoints(s).map((p) => ({ x: p.x, y: p.y, z: s.z })));
  const positions = [];
  const indices = [];
  for (const r of rings) for (const p of r) positions.push(p.x, p.y, p.z);
  for (let s = 0; s < rings.length - 1; s++) {
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      const a = s * count + i;
      const b = s * count + j;
      const c = (s + 1) * count + j;
      const d = (s + 1) * count + i;
      indices.push(a, b, c, a, c, d);
    }
  }
  const cap = (ringIndex) => {
    const base = ringIndex * count;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let i = 0; i < count; i++) {
      cx += positions[(base + i) * 3];
      cy += positions[(base + i) * 3 + 1];
      cz += positions[(base + i) * 3 + 2];
    }
    const centre = positions.length / 3;
    positions.push(cx / count, cy / count, cz / count);
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      indices.push(centre, base + i, base + j);
    }
  };
  if (capStart) cap(0);
  if (capEnd) cap(rings.length - 1);
  return { positions, indices };
}

/** مستطيل مسطح بأربع زوايا؛ الوش بيواجه الاتجاه اللي بنطلبه */
function quad(corners, facing) {
  const [a, b, c, d] = corners;
  const positions = [a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z];
  // normal = (b-a) × (d-a)
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
  const vx = d.x - a.x, vy = d.y - a.y, vz = d.z - a.z;
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const dot = nx * facing.x + ny * facing.y + nz * facing.z;
  const indices = dot >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
  return { positions, indices };
}

/** صندوق (12 مثلث) بـ24 رأس: كل وش واخد نرملته لوحده عشان الحواف تفضل حادة */
function box(cx, cy, cz, w, h, d) {
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const x0 = cx - hw, x1 = cx + hw;
  const y0 = cy - hh, y1 = cy + hh;
  const z0 = cz - hd, z1 = cz + hd;
  const positions = [];
  const indices = [];
  const face = (pts) => {
    const base = positions.length / 3;
    for (const p of pts) positions.push(p[0], p[1], p[2]);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]); // تحت
  face([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]]); // فوق
  face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]); // شمال
  face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]); // يمين
  face([[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]]); // خلف
  face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]); // قدام
  return { positions, indices };
}

/** قرص مسطح (جنط) على محور x، وشّه برّه */
function disc(cx, cy, cz, r, segs = 6, outSign = 1) {
  const positions = [cx, cy, cz];
  const indices = [];
  for (let i = 0; i < segs; i++) {
    const t = (i / segs) * Math.PI * 2;
    positions.push(cx, cy + Math.cos(t) * r, cz + Math.sin(t) * r);
  }
  // اتجاه الوش: (p1-c)×(p2-c) لازم يشاور برّه
  const a = 3, b = 6;
  const uy = positions[a + 1] - cy, uz = positions[a + 2] - cz;
  const vy = positions[b + 1] - cy, vz = positions[b + 2] - cz;
  const nx = uy * vz - uz * vy;
  const flip = nx * outSign < 0;
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs;
    if (flip) indices.push(0, j + 1, i + 1);
    else indices.push(0, i + 1, j + 1);
  }
  return { positions, indices };
}

/**
 * عجلة: أسطوانة على محور x، وشها الخارجي بس مغطى (الوش الداخلي مش بيتشاف
 * من برّه العربية، والسيارة بتوفر 8 مثلثات للعجلة).
 */
function wheel(cx, cy, cz, r, width, segs = 8, outSign = 1) {
  const positions = [];
  const indices = [];
  const xIn = cx - (width / 2) * outSign;
  const xOut = cx + (width / 2) * outSign;
  for (let i = 0; i < segs; i++) {
    const t = (i / segs) * Math.PI * 2;
    const y = cy + Math.cos(t) * r;
    const z = cz + Math.sin(t) * r;
    positions.push(xIn, y, z, xOut, y, z);
  }
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs;
    const a = i * 2;
    const b = i * 2 + 1;
    const c = j * 2 + 1;
    const d = j * 2;
    indices.push(a, d, c, a, c, b);
  }
  // غطاء الوش الخارجي كقطعة لوحدها (عشان اتجاه وشها يتظبط لوحده)
  const capPositions = [xOut, cy, cz];
  const capIndices = [];
  for (let i = 0; i < segs; i++) {
    const t = (i / segs) * Math.PI * 2;
    capPositions.push(xOut, cy + Math.cos(t) * r, cz + Math.sin(t) * r);
  }
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs;
    capIndices.push(0, i + 1, j + 1);
  }
  return { positions, indices, cap: { positions: capPositions, indices: capIndices } };
}

/* ------------------------------------------------------------------ */
/* تجميع القطع                                                        */
/* ------------------------------------------------------------------ */

function makeGroup() {
  return { parts: [] };
}

function push(group, color, geo) {
  group.parts.push({ color, positions: geo.positions, indices: geo.indices });
}

/**
 * دمج القطع في buffers واحد. كل قطعة بتتصحّح واجهتها لوحدها (الحجم الموقّع
 * للقطعة المغلقة، والاتجاه المطلوب للمستطيلات المسطحة) عشان الوش برّه دايمًا.
 */
/** نرملات كل رأس بجمع نرملات المثلثات اللي بتلمسه (بدون تطبيع أثناء الجمع) */
function computeNormals(positions, indices) {
  const n = positions.length / 3;
  const out = new Array(n * 3).fill(0);
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t], b = indices[t + 1], c = indices[t + 2];
    const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
    const bx = positions[b * 3], by = positions[b * 3 + 1], bz = positions[b * 3 + 2];
    const gx = positions[c * 3], gy = positions[c * 3 + 1], gz = positions[c * 3 + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = gx - ax, vy = gy - ay, vz = gz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) {
      out[k * 3] += nx;
      out[k * 3 + 1] += ny;
      out[k * 3 + 2] += nz;
    }
  }
  for (let i = 0; i < n; i++) {
    const len = Math.hypot(out[i * 3], out[i * 3 + 1], out[i * 3 + 2]) || 1;
    out[i * 3] /= len;
    out[i * 3 + 1] /= len;
    out[i * 3 + 2] /= len;
  }
  return out;
}

function merge(group, tint) {
  const positions = [];
  const indices = [];
  const colors = [];
  const normals = [];
  // نقطة جوّه العربية: أي وش لازم نرملته تشاور بعيد عنها
  const ref = { x: 0, y: 0.62, z: 0 };
  for (const part of group.parts) {
    const pos = part.positions;
    let idx = part.indices;
    // اتجاه الوش: مجموع (نرملة المثلث · (مركز المثلث - نقطة جوّه العربية))
    // لو سالب يبقى الوش جوّه — بنقلب القطعة كلها. بتشتغل للقطع المقفولة
    // وللقطع المسطحة (الإزاز، الجنوط، الفوانيس) زي بعض.
    const tri = (t) => [idx[t], idx[t + 1], idx[t + 2]];
    const fnorm = (a, b, c) => {
      const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
      const bx = pos[b * 3], by = pos[b * 3 + 1], bz = pos[b * 3 + 2];
      const gx = pos[c * 3], gy = pos[c * 3 + 1], gz = pos[c * 3 + 2];
      let nx = (by - ay) * (gz - az) - (bz - az) * (gy - ay);
      let ny = (bz - az) * (gx - ax) - (bx - ax) * (gz - az);
      let nz = (bx - ax) * (gy - ay) - (by - ay) * (gx - ax);
      const len = Math.hypot(nx, ny, nz) || 1;
      return { nx: nx / len, ny: ny / len, nz: nz / len, cx: (ax + bx + gx) / 3, cy: (ay + by + gy) / 3, cz: (az + bz + gz) / 3 };
    };
    let score = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = tri(t);
      const f = fnorm(a, b, c);
      score += f.nx * (f.cx - ref.x) + f.ny * (f.cy - ref.y) + f.nz * (f.cz - ref.z);
    }
    if (score < 0) {
      const flipped = [];
      for (let t = 0; t < idx.length; t += 3) flipped.push(idx[t], idx[t + 2], idx[t + 1]);
      idx = flipped;
    }
    const col = tint ? [1, 1, 1] : part.color;
    // رسم مسطّح: كل مثلث برؤوسه ونرملته، فحواف البانلات تفضل حادة
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2];
      const f = fnorm(a, b, c);
      const base = positions.length / 3;
      positions.push(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2], pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2], pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]);
      normals.push(f.nx, f.ny, f.nz, f.nx, f.ny, f.nz, f.nx, f.ny, f.nz);
      for (let k = 0; k < 3; k++) colors.push(col[0], col[1], col[2], 1);
      indices.push(base, base + 1, base + 2);
    }
  }
  return { positions, indices, colors, normals };
}

function hex(h) {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/* ------------------------------------------------------------------ */
/* قطع مشتركة                                                          */
/* ------------------------------------------------------------------ */

const GLASS = '#121b22';
const GLASS_LIGHT = '#26333c';
const TYRE = '#232427';
const RIM = '#cdd2d6';
const CHROME = '#b8bec4';
const LAMP = '#f2ead2';
const TAIL = '#a52a20';
const PLATE = '#e8e6d8';

/** عجل العربية الأربعة + الجنوط */
function addWheels(trim, spec) {
  const { wheelR: r, wheelW: w, frontZ, rearZ, trackX } = spec;
  for (const z of [frontZ, rearZ]) {
    for (const side of [-1, 1]) {
      const wh = wheel(side * trackX, r, z, r, w, 8, side > 0 ? 1 : -1);
      push(trim, hex(TYRE), { positions: wh.positions, indices: wh.indices });
      push(trim, hex(TYRE), wh.cap);
      // جنط: قرص صغير بارز شوية على الوش الخارجي
      push(trim, hex(RIM), disc(side * (trackX + w * 0.53), r, z, r * 0.62, 6, side > 0 ? 1 : -1));
    }
  }
}

/** مرايتين جانبيتين (مستطيل رفيع مايل، وشه برّه) */
function addMirrors(trim, spec) {
  const { width, mirrorZ, mirrorY } = spec;
  const hw = width / 2;
  for (const side of [-1, 1]) {
    const x = side * (hw + 0.075);
    push(trim, hex('#22262a'), quad([
      { x, y: mirrorY - 0.055, z: mirrorZ + 0.045 },
      { x, y: mirrorY - 0.055, z: mirrorZ - 0.045 },
      { x, y: mirrorY + 0.055, z: mirrorZ - 0.045 },
      { x, y: mirrorY + 0.055, z: mirrorZ + 0.045 }
    ], { x: side, y: 0, z: 0 }));
  }
}

/** دعامية كروم: وش + ركنين قصيرين (6 مثلثات بدل 12 للصندوق) */
function addBumper(trim, y, z, halfW, faceSign) {
  const yb = y - 0.058;
  const yt = y + 0.058;
  const zf = z + 0.05 * faceSign;
  const zb = z - 0.05 * faceSign;
  push(trim, hex(CHROME), quad([
    { x: -halfW, y: yb, z: zf }, { x: halfW, y: yb, z: zf },
    { x: halfW, y: yt, z: zf }, { x: -halfW, y: yt, z: zf }
  ], { x: 0, y: 0, z: faceSign }));
  for (const side of [-1, 1]) {
    push(trim, hex(CHROME), quad([
      { x: side * halfW, y: yb, z: zf }, { x: side * halfW, y: yb, z: zb },
      { x: side * halfW, y: yt, z: zb }, { x: side * halfW, y: yt, z: zf }
    ], { x: side, y: 0, z: 0 }));
  }
}

/** فوانيس قدام وخلف + شبكة + لوحة نمرة */
function addLamps(trim, spec) {
  const { width, frontZ, rearZ, lampY } = spec;
  const hw = width / 2;
  const zf = frontZ;
  const zr = rearZ;
  // فوانيس قدام
  for (const side of [-1, 1]) {
    push(trim, hex(LAMP), quad([
      { x: side * (hw * 0.42), y: lampY - 0.055, z: zf },
      { x: side * (hw * 0.86), y: lampY - 0.055, z: zf },
      { x: side * (hw * 0.86), y: lampY + 0.075, z: zf },
      { x: side * (hw * 0.42), y: lampY + 0.075, z: zf }
    ], { x: 0, y: 0, z: 1 }));
  }
  // فوانيس خلف
  for (const side of [-1, 1]) {
    push(trim, hex(TAIL), quad([
      { x: side * (hw * 0.40), y: lampY - 0.06, z: zr },
      { x: side * (hw * 0.86), y: lampY - 0.06, z: zr },
      { x: side * (hw * 0.86), y: lampY + 0.08, z: zr },
      { x: side * (hw * 0.40), y: lampY + 0.08, z: zr }
    ], { x: 0, y: 0, z: -1 }));
  }
  // لوحة نمرة قدام
  push(trim, hex(PLATE), quad([
    { x: -0.16, y: lampY - 0.20, z: zf + 0.005 },
    { x: 0.16, y: lampY - 0.20, z: zf + 0.005 },
    { x: 0.16, y: lampY - 0.08, z: zf + 0.005 },
    { x: -0.16, y: lampY - 0.08, z: zf + 0.005 }
  ], { x: 0, y: 0, z: 1 }));
}

/* ------------------------------------------------------------------ */
/* قطع الإزاز                                                         */
/* ------------------------------------------------------------------ */

/** زجاج جانبي على سطح الكابينة (بيتبع خط السقف عشان مبيطلعش فوقه) */
function addSideGlass(trim, cabin, { zA, zB, yBot, yTop, inset = 0.007 }) {
  for (const side of [-1, 1]) {
    const topA = Math.min(yTop, stationAt(cabin, zA).y1 - 0.05);
    const topB = Math.min(yTop, stationAt(cabin, zB).y1 - 0.05);
    push(trim, hex(GLASS), quad([
      { x: side * (surfaceHalfWidth(cabin, zA, topA) + inset), y: topA, z: zA },
      { x: side * (surfaceHalfWidth(cabin, zB, topB) + inset), y: topB, z: zB },
      { x: side * (surfaceHalfWidth(cabin, zB, yBot) + inset), y: yBot, z: zB },
      { x: side * (surfaceHalfWidth(cabin, zA, yBot) + inset), y: yBot, z: zA }
    ], { x: side, y: 0, z: 0 }));
  }
}

/** زجاج أمامي/خلفي على سطح السقف المايل */
function addScreen(trim, cabin, { zBase, zTop, halfW, face, lift = 0.012 }) {
  const yB = stationAt(cabin, zBase).y1;
  const yT = stationAt(cabin, zTop).y1;
  push(trim, hex(GLASS), quad([
    { x: -halfW, y: yB + lift, z: zBase },
    { x: halfW, y: yB + lift, z: zBase },
    { x: halfW * 0.93, y: yT + lift, z: zTop },
    { x: -halfW * 0.93, y: yT + lift, z: zTop }
  ], face));
}

/* ------------------------------------------------------------------ */
/* موديل ١+٣: فيات 128 (ملاكي) والتاكسي الأبيض                        */
/* ------------------------------------------------------------------ */

const FIAT_BODY = [
  { z: -1.93, hw: 0.660, y0: 0.355, y1: 0.800, n: 6.5 },
  { z: -1.50, hw: 0.738, y0: 0.270, y1: 0.870, n: 6.5 },
  { z: 0.20, hw: 0.748, y0: 0.255, y1: 0.880, n: 7 },
  { z: 1.50, hw: 0.738, y0: 0.275, y1: 0.874, n: 6.5 },
  { z: 1.93, hw: 0.658, y0: 0.355, y1: 0.820, n: 6.5 }
];

/** جسم التاكسي: نفس خط الفيات بمحطتين أقل (بودي صندوقي زي تاكسي القاهرة) */
const TAXI_BODY = [
  { z: -1.93, hw: 0.664, y0: 0.355, y1: 0.805, n: 6.5 },
  { z: -1.50, hw: 0.742, y0: 0.270, y1: 0.874, n: 6.5 },
  { z: 1.50, hw: 0.742, y0: 0.275, y1: 0.878, n: 6.5 },
  { z: 1.93, hw: 0.662, y0: 0.355, y1: 0.824, n: 6.5 }
];

const FIAT_CABIN = [
  { z: -1.32, hw: 0.545, y0: 0.855, y1: 0.895, n: 5 },
  { z: -1.12, hw: 0.650, y0: 0.855, y1: 1.070, n: 5.5 },
  { z: -0.86, hw: 0.688, y0: 0.855, y1: 1.300, n: 6 },
  { z: 0.06, hw: 0.688, y0: 0.855, y1: 1.360, n: 6 },
  { z: 0.50, hw: 0.668, y0: 0.855, y1: 1.285, n: 6 },
  { z: 0.86, hw: 0.545, y0: 0.855, y1: 0.900, n: 5 }
];

// الكابينة بتضيق ناحية السقف (tumblehome)
for (const st of FIAT_CABIN) st.topW = 0.865;

const FIAT_SPEC = {
  id: 'fiat',
  ar: 'فيات 128',
  length: 3.86, width: 1.50, height: 1.37,
  wheelR: 0.285, wheelW: 0.190,
  frontZ: 1.20, rearZ: -1.20, trackX: 0.650,
  lampY: 0.605, mirrorZ: 0.74, mirrorY: 1.00,
  collider: { hx: 0.75, hy: 0.685, hz: 1.93 }
};

/** إزاز السيدان: قدام + خلف + جانبي */
function addSedanGlass(trim, cabin) {
  addScreen(trim, cabin, { zBase: 0.845, zTop: 0.545, halfW: 0.505, face: { x: 0, y: 0.5, z: 0.86 } });
  addScreen(trim, cabin, { zBase: -1.295, zTop: -1.125, halfW: 0.505, face: { x: 0, y: 0.4, z: -0.9 } });
  addSideGlass(trim, cabin, { zA: 0.42, zB: -1.02, yBot: 0.905, yTop: 1.20 });
}

/** فيات ملاكي: بودي بلون العربية + كروم */
function buildFiat() {
  const paint = makeGroup();
  const trim = makeGroup();
  push(paint, null, loft(FIAT_BODY, 10));
  push(paint, null, loft(FIAT_CABIN, 10));
  addSedanGlass(trim, FIAT_CABIN);
  addLamps(trim, { width: 1.50, frontZ: 1.955, rearZ: -1.955, lampY: 0.605 });
  addBumper(trim, 0.455, 1.925, 0.72, 1);
  addBumper(trim, 0.455, -1.925, 0.72, -1);
  push(trim, hex('#2b2f33'), quad([
    { x: -0.30, y: 0.52, z: 1.958 }, { x: 0.30, y: 0.52, z: 1.958 },
    { x: 0.30, y: 0.71, z: 1.958 }, { x: -0.30, y: 0.71, z: 1.958 }
  ], { x: 0, y: 0, z: 1 }));
  addMirrors(trim, FIAT_SPEC);
  addWheels(trim, FIAT_SPEC);
  return { spec: FIAT_SPEC, paint, trim };
}

/** تاكسي القاهرة الأبيض: نفس الهيكل بلون ثابت + شريط أسود + لافتة على السقف */
function buildTaxi(red = false) {
  const body = makeGroup();
  const white = hex('#f0efe6');
  push(body, red ? hex('#aa352b') : white, loft(TAXI_BODY, 6));
  push(body, white, loft(FIAT_CABIN, 6));
  addSedanGlass(body, FIAT_CABIN);
  addLamps(body, { width: 1.50, frontZ: 1.955, rearZ: -1.955, lampY: 0.605 });
  addBumper(body, 0.455, 1.925, 0.72, 1);
  addBumper(body, 0.455, -1.925, 0.72, -1);
  push(body, hex('#2b2f33'), quad([
    { x: -0.30, y: 0.52, z: 1.958 }, { x: 0.30, y: 0.52, z: 1.958 },
    { x: 0.30, y: 0.71, z: 1.958 }, { x: -0.30, y: 0.71, z: 1.958 }
  ], { x: 0, y: 0, z: 1 }));
  // شريط التاكسي الأسود على الأبواب
  for (const side of [-1, 1]) {
    const zA = 0.42, zB = -1.00, yBot = 0.615, yTop = 0.705;
    push(body, hex('#16181a'), quad([
      { x: side * (surfaceHalfWidth(FIAT_BODY, zA, yTop) + 0.007), y: yTop, z: zA },
      { x: side * (surfaceHalfWidth(FIAT_BODY, zB, yTop) + 0.007), y: yTop, z: zB },
      { x: side * (surfaceHalfWidth(FIAT_BODY, zB, yBot) + 0.007), y: yBot, z: zB },
      { x: side * (surfaceHalfWidth(FIAT_BODY, zA, yBot) + 0.007), y: yBot, z: zA }
    ], { x: side, y: 0, z: 0 }));
  }
  // لافتة التاكسي على السقف (قاعدة على سطح السقف مباشرة)
  push(body, hex('#f7f5ea'), box(0, 1.408, 0.10, 0.42, 0.105, 0.19));
  addMirrors(body, FIAT_SPEC);
  addWheels(body, FIAT_SPEC);
  return { spec: { ...FIAT_SPEC, id: red?'taxired':'taxi', ar: red?'تاكسي أحمر':'تاكسي أبيض', seats:4 }, paint: null, trim: body };
}

/* ------------------------------------------------------------------ */
/* موديل ٢: لادا 2107                                                  */
/* ------------------------------------------------------------------ */

const LADA_BODY = [
  { z: -2.07, hw: 0.715, y0: 0.375, y1: 0.830, n: 6.5 },
  { z: -1.66, hw: 0.795, y0: 0.290, y1: 0.905, n: 6.5 },
  { z: 0.20, hw: 0.805, y0: 0.275, y1: 0.915, n: 7 },
  { z: 1.64, hw: 0.795, y0: 0.295, y1: 0.908, n: 6.5 },
  { z: 2.07, hw: 0.712, y0: 0.375, y1: 0.850, n: 6.5 }
];

const LADA_CABIN = [
  { z: -1.44, hw: 0.580, y0: 0.890, y1: 0.930, n: 5 },
  { z: -1.24, hw: 0.695, y0: 0.890, y1: 1.115, n: 5.5 },
  { z: -0.96, hw: 0.735, y0: 0.890, y1: 1.345, n: 6 },
  { z: 0.04, hw: 0.735, y0: 0.890, y1: 1.400, n: 6 },
  { z: 0.48, hw: 0.712, y0: 0.890, y1: 1.320, n: 6 },
  { z: 0.86, hw: 0.578, y0: 0.890, y1: 0.935, n: 5 }
];

for (const st of LADA_CABIN) st.topW = 0.868;

const LADA_SPEC = {
  id: 'lada',
  ar: 'لادا 2107',
  length: 4.14, width: 1.61, height: 1.42,
  wheelR: 0.300, wheelW: 0.200,
  frontZ: 1.22, rearZ: -1.21, trackX: 0.700,
  lampY: 0.640, mirrorZ: 0.78, mirrorY: 1.05,
  collider: { hx: 0.81, hy: 0.71, hz: 2.07 }
};

function buildLada() {
  const paint = makeGroup();
  const trim = makeGroup();
  push(paint, null, loft(LADA_BODY, 10));
  push(paint, null, loft(LADA_CABIN, 10));
  addScreen(trim, LADA_CABIN, { zBase: 0.845, zTop: 0.535, halfW: 0.545, face: { x: 0, y: 0.5, z: 0.86 } });
  addScreen(trim, LADA_CABIN, { zBase: -1.415, zTop: -1.245, halfW: 0.545, face: { x: 0, y: 0.4, z: -0.9 } });
  addSideGlass(trim, LADA_CABIN, { zA: 0.40, zB: -1.14, yBot: 0.945, yTop: 1.24 });
  addLamps(trim, { width: 1.61, frontZ: 2.09, rearZ: -2.09, lampY: 0.640 });
  // شبكة كروم عريضة (شكل اللادا)
  push(trim, hex(CHROME), quad([
    { x: -0.44, y: 0.565, z: 2.093 }, { x: 0.44, y: 0.565, z: 2.093 },
    { x: 0.44, y: 0.755, z: 2.093 }, { x: -0.44, y: 0.755, z: 2.093 }
  ], { x: 0, y: 0, z: 1 }));
  addBumper(trim, 0.495, 2.055, 0.77, 1);
  addBumper(trim, 0.495, -2.055, 0.77, -1);
  addMirrors(trim, LADA_SPEC);
  addWheels(trim, LADA_SPEC);
  return { spec: LADA_SPEC, paint, trim };
}

/* ------------------------------------------------------------------ */
/* موديل ٤: ميكروباص (هاي إيس)                                         */
/* ------------------------------------------------------------------ */

const MICRO_BODY = [
  { z: -2.32, hw: 0.780, y0: 0.440, y1: 1.910, n: 6 },
  { z: -2.10, hw: 0.850, y0: 0.365, y1: 1.990, n: 6.5 },
  { z: -0.55, hw: 0.862, y0: 0.335, y1: 2.025, n: 7 },
  { z: 1.45, hw: 0.862, y0: 0.335, y1: 2.025, n: 7 },
  { z: 2.06, hw: 0.848, y0: 0.370, y1: 1.940, n: 6.5 },
  { z: 2.30, hw: 0.775, y0: 0.445, y1: 1.800, n: 6 }
];

for (const st of MICRO_BODY) st.topW = 0.945;

const MICRO_SPEC = {
  id: 'micro',
  ar: 'ميكروباص',
  length: 4.62, width: 1.73, height: 2.03,
  wheelR: 0.320, wheelW: 0.215,
  frontZ: 1.48, rearZ: -1.46, trackX: 0.740,
  lampY: 0.760, mirrorZ: 1.98, mirrorY: 1.45,
  collider: { hx: 0.87, hy: 1.02, hz: 2.31 }
};

function buildMicro() {
  const body = makeGroup();
  const white = hex('#eeede4');
  push(body, white, loft(MICRO_BODY, 10));
  // زجاج أمامي (مائل) وخلفي
  push(body, hex(GLASS), quad([
    { x: -0.66, y: 1.14, z: 2.262 },
    { x: 0.66, y: 1.14, z: 2.262 },
    { x: 0.63, y: 1.85, z: 2.088 },
    { x: -0.63, y: 1.85, z: 2.088 }
  ], { x: 0, y: 0.35, z: 0.95 }));
  push(body, hex(GLASS), quad([
    { x: -0.66, y: 1.24, z: -2.312 },
    { x: 0.66, y: 1.24, z: -2.312 },
    { x: 0.66, y: 1.82, z: -2.312 },
    { x: -0.66, y: 1.82, z: -2.312 }
  ], { x: 0, y: 0, z: -1 }));
  // شبابيك جانبية طويلة (٢ لكل ناحية) + شريط أزرق
  for (const side of [-1, 1]) {
    for (const [zA, zB] of [[1.70, 0.02], [-0.18, -1.95]]) {
      const yBot = 1.22, yTop = 1.80;
      push(body, hex(GLASS), quad([
        { x: side * (surfaceHalfWidth(MICRO_BODY, zA, yTop) + 0.007), y: yTop, z: zA },
        { x: side * (surfaceHalfWidth(MICRO_BODY, zB, yTop) + 0.007), y: yTop, z: zB },
        { x: side * (surfaceHalfWidth(MICRO_BODY, zB, yBot) + 0.007), y: yBot, z: zB },
        { x: side * (surfaceHalfWidth(MICRO_BODY, zA, yBot) + 0.007), y: yBot, z: zA }
      ], { x: side, y: 0, z: 0 }));
    }
    const zA2 = 2.00, zB2 = -2.06, yB = 1.00, yT = 1.13;
    push(body, hex('#2b5fa8'), quad([
      { x: side * (surfaceHalfWidth(MICRO_BODY, zA2, yT) + 0.007), y: yT, z: zA2 },
      { x: side * (surfaceHalfWidth(MICRO_BODY, zB2, yT) + 0.007), y: yT, z: zB2 },
      { x: side * (surfaceHalfWidth(MICRO_BODY, zB2, yB) + 0.007), y: yB, z: zB2 },
      { x: side * (surfaceHalfWidth(MICRO_BODY, zA2, yB) + 0.007), y: yB, z: zA2 }
    ], { x: side, y: 0, z: 0 }));
  }
  addLamps(body, { width: 1.73, frontZ: 2.315, rearZ: -2.335, lampY: 0.760 });
  addBumper(body, 0.575, 2.300, 0.81, 1);
  addBumper(body, 0.575, -2.320, 0.81, -1);
  addMirrors(body, MICRO_SPEC);
  addWheels(body, MICRO_SPEC);
  for(const side of [-1,1]) push(body,hex('#494f54'),box(side*0.56,2.10,-0.27,0.045,0.07,2));
  for(const z of [-1.13,-0.68,-0.23,0.22,0.67]) push(body,hex('#62676b'),box(0,2.07,z,1.18,0.045,0.046));
  return { spec: {...MICRO_SPEC,seats:14}, paint: null, trim: body };
}

/* ------------------------------------------------------------------ */
/* موديل ٥: عربية نقل صغيرة (كابينة قدامها المحرك + صندوق مفتوح)       */
/* ------------------------------------------------------------------ */

const TRUCK_CAB = [
  { z: 0.95, hw: 0.800, y0: 0.620, y1: 1.660, n: 6 },
  { z: 1.55, hw: 0.830, y0: 0.560, y1: 1.745, n: 6.5 },
  { z: 2.06, hw: 0.822, y0: 0.560, y1: 1.700, n: 6.5 },
  { z: 2.28, hw: 0.762, y0: 0.625, y1: 1.520, n: 6 }
];

for (const st of TRUCK_CAB) st.topW = 0.93;

const TRUCK_SPEC = {
  id: 'truck',
  ar: 'نقل صغير',
  length: 4.58, width: 1.74, height: 1.98,
  wheelR: 0.345, wheelW: 0.220,
  frontZ: 1.40, rearZ: -1.28, trackX: 0.715,
  lampY: 0.760, mirrorZ: 2.06, mirrorY: 1.50,
  collider: { hx: 0.87, hy: 0.99, hz: 2.29 }
};

function buildTruck() {
  const paint = makeGroup();
  const trim = makeGroup();
  push(paint, null, loft(TRUCK_CAB, 6));
  // زجاج أمامي كبير على وش الكابينة
  push(trim, hex(GLASS), quad([
    { x: -0.70, y: 1.045, z: 2.292 },
    { x: 0.70, y: 1.045, z: 2.292 },
    { x: 0.70, y: 1.500, z: 2.292 },
    { x: -0.70, y: 1.500, z: 2.292 }
  ], { x: 0, y: 0, z: 1 }));
  // شبابيك الكابينة الجانبية
  addSideGlass(trim, TRUCK_CAB, { zA: 2.06, zB: 1.12, yBot: 1.10, yTop: 1.58, inset: 0.014 });
  // الشاسيه
  push(trim, hex('#2a2d31'), box(0, 0.470, 0.05, 1.06, 0.180, 4.30));
  // الصندوق: أرضية + حيطة شمال ويمين + باب خلفي + حاجز ورا الكابينة
  push(paint, null, box(0, 0.775, -0.72, 1.70, 0.110, 2.62));
  push(paint, null, box(-0.825, 1.010, -0.72, 0.070, 0.430, 2.62));
  push(paint, null, box(0.825, 1.010, -0.72, 0.070, 0.430, 2.62));
  push(paint, null, box(0, 1.035, -2.010, 1.70, 0.480, 0.070));
  push(paint, null, box(0, 1.090, 0.585, 1.70, 0.590, 0.070));
  /* b999 (المالك): صندوق الشاحنة كان **بلا سقف** — من الورا ومن فوق بتشوف باطن أسود
     مفرود فوق العجل («لوح أسود» في لقطة المالك). السقف اتضاف، والباب الخلفي بقى
     بالارتفاع الكامل من أرضية الصندوق للسقف. */
  push(paint, null, box(0, 1.245, -0.72, 1.70, 0.075, 2.62));
  addLamps(trim, { width: 1.74, frontZ: 2.315, rearZ: -2.075, lampY: 0.760 });
  addBumper(trim, 0.535, 2.300, 0.83, 1);
  addMirrors(trim, TRUCK_SPEC);
  addWheels(trim, TRUCK_SPEC);
  return { spec: TRUCK_SPEC, paint, trim };
}

/* ------------------------------------------------------------------ */
/* الواجهة                                                            */
/* ------------------------------------------------------------------ */

function simpleFleet(id,ar,length,width,height,seats,draw) {
  const trim=makeGroup(); const b=(color,...dims)=>push(trim,hex(color),box(...dims));
  const w=(x,z,r,t=0.17)=>push(trim,hex('#202328'),wheel(x,r,z,r,t,8,x<0?-1:1));
  draw(b,w,trim);
  return {spec:{id,ar,length,width,height,seats,collider:{hx:width/2,hy:height/2,hz:length/2}},paint:null,trim};
}
const hatch=()=>simpleFleet('hatch','هاتشباك',3.65,1.63,1.49,5,(b,w,g)=>{
  const h=0.78, c='#526e97';
  b(c,0,h-0.12,-0.05,1.57,0.64,3.5);b(c,0,1.14,-0.28,1.43,0.56,2.21);
  b('#243741',0,1.22,0.838,1.16,0.31,0.025);b('#243741',0,1.23,-1.399,1.21,0.32,0.026);
  for(const x of [-0.73,0.73]){b('#243741',x,1.16,-0.24,0.025,0.31,1.76);for(const z of [-1.12,1.09])w(x,z,0.27);}
  addLamps(g,{width:1.63,frontZ:1.702,rearZ:-1.802,lampY:0.73});
});
const tuk=()=>simpleFleet('tuk','توك توك',2.63,1.26,1.77,3,(b,w)=>{
  b('#31383b',0,0.38,-0.02,1.08,0.31,2.22);b('#e6ae29',0,1.64,-0.27,1.22,0.18,1.98);
  b('#49544d',0,0.85,-0.73,1.06,0.61,0.95); b('#252b2c',0,0.9,0.77,0.38,0.45,0.50);
  for(const x of [-0.54,0.54]){b('#20272a',x,1.19,0.56,0.052,0.86,0.052);b('#20272a',x,1.19,-0.96,0.052,0.86,0.052);w(x,-0.81,0.29,0.14);}w(0,0.98,0.28,0.13);
  b('#f7df9b',0,0.93,1.035,0.17,0.13,0.04);
});
const bus=()=>simpleFleet('bus','أتوبيس هيئة النقل',9.5,2.48,3.07,33,(b,w,g)=>{
  b('#35625a',0,1.27,0,2.42,1.65,9.4);b('#dfd7ba',0,2.49,0,2.42,1.12,9.4);
  b('#23313c',0,2.39,4.71,2.13,0.85,0.026);b('#23313c',0,2.4,-4.71,2.04,0.70,0.026);
  b('#22584f',0,2.975,4.725,1.18,0.17,0.04);
  for(const x of [-1.22,1.22]){ for(let k=0;k<6;k++)b('#263c45',x,2.41,3.43-k*1.36,0.03,0.70,1.13);for(const z of [-2.8,2.85])w(x*0.92,z,0.48,0.26);}
  addLamps(g,{width:2.45,frontZ:4.71,rearZ:-4.71,lampY:0.76});
});
/* b996 (المالك): الموتوسيكل والراكب كانوا **صناديق مركّبة فوق بعض** — من كاميرا اللاعب
   في الشارع كانوا بيبانوا كارثة (صندوق أصفر فوق صندوق، عمود أسود، عجلين شكلهم حلقات).
   اتعادوا من الأول: عجل مدوّر بمقاس حقيقي (r=٠٫٣٠، ١٢ ضلع)، شاسيه وتانك وسرچ ورفّ،
   مقود بجريبس ومرايات، فانوس، شكمان، وصندوق توصيل بحجم معقول على الرفّ.
   والراكب بقى **قاعد** مش واقف: فخد أفقي وساق نازلة على المسند وإيدين على المقود.
   نفس الأبعاد (٢٫٠٨ × ٠٫٧٧ × ١٫٧٥) عشان الفيزيك والكوليدر ما يتغيّروش. */
function drawDeliveryRider(b){
  const skin = '#c39a63', suit = '#2c3640', glove = '#1d2329', helm = '#e8e2d2';
  // حوض + بطن (قاعد على السرج)
  b(suit, 0, 0.93, -0.10, 0.34, 0.20, 0.30);
  b(suit, 0, 1.13, -0.02, 0.36, 0.30, 0.26);
  // صدر مايل لقدّام شوية + كتفين
  b(suit, 0, 1.32, 0.04, 0.40, 0.18, 0.24);
  b(suit, 0, 1.41, 0.06, 0.44, 0.12, 0.22);
  // رقبة + راس + خوذة
  b(skin, 0, 1.51, 0.06, 0.13, 0.09, 0.13);
  b(skin, 0, 1.59, 0.07, 0.21, 0.19, 0.22);
  b(helm, 0, 1.66, 0.05, 0.235, 0.13, 0.245);
  b('#20262c', 0, 1.585, 0.175, 0.175, 0.085, 0.03);        // وش الخوذة
  // دراعات: عضد لفوق-قدّام، وساعد نازل على المقود
  for (const x of [-0.235, 0.235]) {
    b(suit, x, 1.34, 0.16, 0.105, 0.105, 0.30);
    b(suit, x, 1.19, 0.40, 0.095, 0.095, 0.30);
    b(glove, x, 1.06, 0.55, 0.10, 0.09, 0.12);
  }
  // فخد أفقي لقدّام + سمانة نازلة + رجل على المسند
  for (const x of [-0.145, 0.145]) {
    b(suit, x, 0.90, 0.14, 0.135, 0.155, 0.42);
    b(suit, x, 0.66, 0.32, 0.125, 0.36, 0.135);
    b('#15191d', x, 0.44, 0.36, 0.125, 0.08, 0.23);
  }
  // شنطة صغيرة على الضهر
  b('#39424c', 0, 1.24, -0.20, 0.30, 0.26, 0.14);
}
export const deliveryRider=()=>simpleFleet('rider','عامل توصيل',2.08,0.77,1.75,1,drawDeliveryRider);
const deliveryBike=()=>simpleFleet('deliverybike','موتوسيكل توصيل',2.08,0.77,1.75,1,(b,w)=>{
  const tyre='#1b1e21', steel='#8d949b', dark='#2a2f34', boxCol='#c9a227';
  /* عجل مدوّر حقيقي — ١٢ ضلع، نصف قطر ٠٫٣٠، عرض ٠٫١٠، والوش الخارجي على الجنب. */
  w(0, 0.72, 0.30, 0.10);
  w(0, -0.66, 0.30, 0.10);
  // شوكة قدّام (عمودين رفيعين) + عمود الدركسون
  for (const x of [-0.075, 0.075]) b(steel, x, 0.64, 0.715, 0.035, 0.62, 0.045);
  b(dark, 0, 0.86, 0.66, 0.09, 0.20, 0.09);
  // مقود + جريبس + مرايات
  b(steel, 0, 1.00, 0.63, 0.60, 0.035, 0.035);
  for (const x of [-0.265, 0.265]) {
    b(dark, x, 1.00, 0.63, 0.085, 0.055, 0.055);
    b(steel, x, 1.09, 0.62, 0.018, 0.17, 0.018);
    b(dark, x, 1.18, 0.615, 0.085, 0.055, 0.02);
  }
  // فانوس قدّام + عدسة
  b(dark, 0, 0.93, 0.685, 0.15, 0.13, 0.07);
  b('#f4ecc9', 0, 0.93, 0.722, 0.11, 0.09, 0.02);
  // تانك + سرج + شاسيه
  b('#2f6b57', 0, 0.83, 0.26, 0.24, 0.15, 0.42);
  b('#1a1d20', 0, 0.87, -0.16, 0.25, 0.08, 0.50);
  b(dark, 0, 0.70, 0.02, 0.09, 0.10, 0.86);
  // موتور + شكمان
  b('#3a4147', 0, 0.46, 0.04, 0.22, 0.24, 0.32);
  b(steel, 0.135, 0.40, -0.22, 0.055, 0.055, 0.72);
  // رفّ خلفي + صندوق التوصيل (بحجم معقول) + غطا
  b(dark, 0, 0.86, -0.62, 0.34, 0.05, 0.34);
  b(boxCol, 0, 1.06, -0.62, 0.42, 0.36, 0.38);
  b('#e3c04a', 0, 1.245, -0.62, 0.44, 0.03, 0.40);
  // رفارف + مسند رجل + ستاند
  b(dark, 0, 0.52, 0.74, 0.13, 0.05, 0.30);
  b(dark, 0, 0.52, -0.68, 0.13, 0.05, 0.30);
  for (const x of [-0.18, 0.18]) b(steel, x, 0.42, 0.30, 0.10, 0.035, 0.035);
  b('#20262c', -0.20, 0.20, -0.30, 0.03, 0.40, 0.03);
  drawDeliveryRider(b);
});
export const TRAFFIC_BUILDERS = [buildFiat, buildLada, buildTaxi, buildMicro, buildTruck, hatch, tuk, bus, deliveryBike, ()=>buildTaxi(true)];

/** الهندسة الخام لموديل: { spec, paint: buffers|null, trim: buffers } */
export function modelGeometry(builder) {
  const m = builder();
  return {
    spec: m.spec,
    paint: m.paint && m.paint.parts.length ? merge(m.paint, true) : null,
    trim: merge(m.trim, false)
  };
}

/** ألوان البودي الملاكي (مصر: أبيض/فضي/كحلي/أحمر غامق/بيج/رمادي) */
export const PAINT_COLORS = {
  fiat: ['#e9e7e0', '#b9bec3', '#243a56', '#8d2c2a', '#cfc6ac', '#3b4046'],
  lada: ['#dedbd2', '#8b9aa6', '#26405f', '#6e6b64', '#a63c33', '#e9e7e0'],
  truck: ['#d9d8d0', '#2f5a8c', '#5f6a55', '#b4453c']
};
