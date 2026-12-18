/**
 * Cairo Taxi 4.0 — the taxi model.
 *
 * Procedural Babylon mesh: no GLB, no texture files, nothing to download.
 * The body is a loft: a stack of cross-sections along +z, skinned into a
 * single smooth shell. That is what makes it read as a car instead of a
 * pile of boxes — the silhouette comes from the stations, not from bevels.
 *
 * It reads as a Cairo white taxi: white shell, black-and-white checker band
 * along the doors, roof sign, steel wheels, chrome bumpers.
 *
 * The module takes BABYLON as an argument and never imports it, exactly like
 * the vehicle controller takes RAPIER. Nothing here touches the physics.
 *
 * Coordinate frame (same as the vehicle module): +y up, +z FORWARD,
 * +x is the car's LEFT. Babylon is left-handed by default, so the scene must
 * be created with `scene.useRightHandedSystem = true`.
 *
 * The physics body's origin is the centre of mass, ~0.56 m above the ground.
 * The meshes here are built in ground coordinates (y = 0 is the road), so
 * they hang under a `shell` node that cancels the ride height. Call
 * syncVisual(taxi.body) — never the shell.
 *
 *   const taxi = buildTaxi(BABYLON, scene, { plate: "7345" });
 *   // every frame, after car.step()/world.step():
 *   car.syncVisual(taxi.body);
 *   applyWheelTransforms(BABYLON, car, taxi.wheels);
 */

/** metres, straight out of PROFILES.taxi so model and physics cannot drift */
export const TAXI_DIMS = {
  length: 4.3,
  width: 1.7,
  height: 1.46,
  wheelbase: 2.68,
  track: 1.52,
  wheelRadius: 0.33,
  wheelWidth: 0.22,
  frontAxleZ: 1.36,
  rearAxleZ: -1.32,
  /** centre of mass above the road at rest — matches the bench's ride height */
  rideHeight: 0.56,
};

const COLORS = {
  body: "#f2f1ea",
  glass: "#10171d",
  trim: "#16181a",
  chrome: "#c6cbd0",
  lamp: "#fff6dc",
  tail: "#b8271e",
  indicator: "#dd8a1c",
  plate: "#f7f7f2",
  checkerDark: "#141414",
  checkerLight: "#f2f1ea",
  sign: "#f8f6ee",
};

/* ------------------------------------------------------------------ */
/* cross-sections and the loft                                         */
/* ------------------------------------------------------------------ */

const smooth = (t) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/**
 * How wide the shell is at a given height, as a fraction of its local half
 * width. Sills tuck under, the greenhouse pulls in above the beltline.
 */
function widthScale(y) {
  if (y <= 0.30) return 0.955;
  if (y <= 0.94) return 0.955 + 0.045 * smooth((y - 0.30) / 0.64);
  return 1 - 0.115 * smooth((y - 0.94) / 0.52);
}

/** rounded-rectangle ring in the x/y plane; n = 4 is soft, 8 is nearly a box */
function ring(hw, y0, y1, n, count) {
  const yc = (y0 + y1) / 2;
  const hh = (y1 - y0) / 2;
  const e = 2 / n;
  const out = [];
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const x = hw * Math.sign(c) * Math.pow(Math.abs(c), e);
    const y = yc + hh * Math.sign(s) * Math.pow(Math.abs(s), e);
    out.push({ x: x * widthScale(y), y });
  }
  return out;
}

/**
 * Skin a list of {z, hw, y0, y1, n} stations into one mesh.
 * `count` points per ring, quads between rings, a fan cap at each end.
 */
function loft(BABYLON, name, stations, count, scene, opts = {}) {
  const rings = stations.map((s) =>
    ring(s.hw, s.y0, s.y1, s.n || 4, count).map((p) => ({ x: p.x, y: p.y, z: s.z }))
  );

  const positions = [];
  const indices = [];
  const uvs = [];

  for (const r of rings) {
    for (const p of r) {
      positions.push(p.x, p.y, p.z);
      uvs.push((p.x + 1) / 2, (p.z + 3) / 6);
    }
  }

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

  const cap = (ringIndex, flip) => {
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
    uvs.push(0.5, 0.5);
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      if (flip) indices.push(centre, base + j, base + i);
      else indices.push(centre, base + i, base + j);
    }
  };
  if (opts.capStart !== false) cap(0, true);
  if (opts.capEnd !== false) cap(rings.length - 1, false);

  const normals = [];
  BABYLON.VertexData.ComputeNormals(positions, indices, normals);

  // make sure the shell faces outward: the widest vertex must have a normal
  // pointing the same way it does
  let widest = 0;
  let widestX = 0;
  for (let i = 0; i < positions.length / 3; i++) {
    const x = positions[i * 3];
    if (Math.abs(x) > Math.abs(widestX)) {
      widestX = x;
      widest = i;
    }
  }
  if (normals[widest * 3] * widestX < 0) {
    for (let i = 0; i < indices.length; i += 3) {
      const t = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = t;
    }
    BABYLON.VertexData.ComputeNormals(positions, indices, normals);
  }

  const mesh = new BABYLON.Mesh(name, scene);
  const vd = new BABYLON.VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.uvs = uvs;
  vd.applyToMesh(mesh, false);
  return mesh;
}

/* ------------------------------------------------------------------ */
/* the shape of the car                                                */
/* ------------------------------------------------------------------ */

/** lower shell: sills, doors, hood, boot. z, halfWidth, yBottom, yTop */
const BODY_STATIONS = [
  /* b337: الربع الخلفي اتوسّع — كان بينحف لـ٠٫٧٥٥ عند أقصى الخلف فالعجل (وشّه ٠٫٨٤)
     كان بيطلع بره البانل من ورا. بقى ٠٫٨٠ خلفًا و٠٫٨٦٢ عند القوس = الرفرف بيغطي الكاوتش
     (وبيطابق كوليدر العربية ٠٫٨٦). */
  { z: -2.15, hw: 0.80, y0: 0.37, y1: 0.86, n: 5 },
  { z: -2.04, hw: 0.845, y0: 0.29, y1: 0.92, n: 4.5 },
  { z: -1.84, hw: 0.862, y0: 0.245, y1: 0.955, n: 4 },
  /* b336: قوس العجل الخلفي — الحد السفلي بيقوس فوق الكاوتش (نص قطر العجلة ٠٫٣١
     ومركزها على ٠٫٣٣، فأعلى الكاوتش ٠٫٦٤). القوس بيمشي على دايرة العجلة + ٢ سم
     وبيرجع لخط البودي العادي (٠٫٢١) على أطرافه. */
  { z: -1.78, hw: 0.862, y0: 0.215, y1: 0.965, n: 4 },
  { z: -1.62, hw: 0.862, y0: 0.44, y1: 0.972, n: 4 },
  { z: -1.47, hw: 0.862, y0: 0.585, y1: 0.978, n: 4 },
  { z: -1.32, hw: 0.862, y0: 0.66, y1: 0.98, n: 4 },
  { z: -1.17, hw: 0.862, y0: 0.585, y1: 0.982, n: 4 },
  { z: -1.02, hw: 0.862, y0: 0.44, y1: 0.984, n: 4 },
  { z: -0.87, hw: 0.855, y0: 0.215, y1: 0.986, n: 4 },
  { z: -0.50, hw: 0.85, y0: 0.21, y1: 0.99, n: 4 },
  { z: 0.10, hw: 0.85, y0: 0.21, y1: 0.99, n: 4 },
  { z: 0.62, hw: 0.85, y0: 0.21, y1: 0.985, n: 4 },
  { z: 1.00, hw: 0.845, y0: 0.22, y1: 0.975, n: 4 },
  /* b336: قوس العجل الأمامي — نفس دايرة العجلة (محور ١٫٣٦) */
  { z: 1.06, hw: 0.845, y0: 0.215, y1: 0.972, n: 4 },
  { z: 1.21, hw: 0.845, y0: 0.44, y1: 0.968, n: 4 },
  { z: 1.36, hw: 0.845, y0: 0.66, y1: 0.962, n: 4 },
  { z: 1.51, hw: 0.84, y0: 0.44, y1: 0.952, n: 4 },
  { z: 1.66, hw: 0.835, y0: 0.215, y1: 0.94, n: 4 },
  { z: 2.00, hw: 0.805, y0: 0.29, y1: 0.90, n: 4.5 },
  { z: 2.15, hw: 0.75, y0: 0.38, y1: 0.845, n: 5 },
];

/** greenhouse: beltline to roof. The rake of the screens is the yTop ramp. */
const CABIN_STATIONS = [
  { z: -1.20, hw: 0.665, y0: 0.93, y1: 0.965, n: 6 },
  { z: -1.05, hw: 0.755, y0: 0.93, y1: 1.09, n: 6 },
  { z: -0.88, hw: 0.785, y0: 0.93, y1: 1.26, n: 7 },
  { z: -0.68, hw: 0.795, y0: 0.93, y1: 1.375, n: 8 },
  { z: -0.46, hw: 0.80, y0: 0.93, y1: 1.44, n: 8 },
  { z: 0.00, hw: 0.80, y0: 0.93, y1: 1.46, n: 8 },
  { z: 0.30, hw: 0.80, y0: 0.93, y1: 1.452, n: 8 },
  { z: 0.52, hw: 0.795, y0: 0.93, y1: 1.42, n: 8 },
  { z: 0.72, hw: 0.785, y0: 0.93, y1: 1.30, n: 7 },
  { z: 0.88, hw: 0.765, y0: 0.93, y1: 1.08, n: 6 },
  { z: 1.00, hw: 0.665, y0: 0.93, y1: 0.955, n: 6 },
];

/** half width of the lower shell at (z, y) — used to lay trim on the doors */
function bodySideX(z, y) {
  const S = BODY_STATIONS;
  if (z <= S[0].z) return S[0].hw * widthScale(y);
  if (z >= S[S.length - 1].z) return S[S.length - 1].hw * widthScale(y);
  for (let i = 0; i < S.length - 1; i++) {
    const a = S[i];
    const b = S[i + 1];
    if (z >= a.z && z <= b.z) {
      const t = (z - a.z) / (b.z - a.z);
      const hw = a.hw + (b.hw - a.hw) * t;
      const y0 = a.y0 + (b.y0 - a.y0) * t;
      const y1 = a.y1 + (b.y1 - a.y1) * t;
      const n = a.n + (b.n - a.n) * t;
      const yc = (y0 + y1) / 2;
      const hh = (y1 - y0) / 2;
      // clamp away from the very top/bottom of the ring: at v = 1 the shape
      // is 0, which would pull a window corner onto the centreline
      const v = Math.min(0.94, Math.abs((y - yc) / hh));
      const shape = Math.pow(Math.max(0, 1 - Math.pow(v, n)), 1 / n);
      return hw * shape * widthScale(y);
    }
  }
  return 0.85;
}

/** half width of the greenhouse at (z, y) — used to lay the glass in */
function cabinSideX(z, y) {
  const S = CABIN_STATIONS;
  if (z <= S[0].z) return S[0].hw * widthScale(y);
  if (z >= S[S.length - 1].z) return S[S.length - 1].hw * widthScale(y);
  for (let i = 0; i < S.length - 1; i++) {
    const a = S[i];
    const b = S[i + 1];
    if (z >= a.z && z <= b.z) {
      const t = (z - a.z) / (b.z - a.z);
      const hw = a.hw + (b.hw - a.hw) * t;
      const y0 = a.y0 + (b.y0 - a.y0) * t;
      const y1 = a.y1 + (b.y1 - a.y1) * t;
      const n = a.n + (b.n - a.n) * t;
      const yc = (y0 + y1) / 2;
      const hh = Math.max(1e-4, (y1 - y0) / 2);
      // clamp away from the very top/bottom of the ring: at v = 1 the shape
      // is 0, which would pull a window corner onto the centreline
      const v = Math.min(0.94, Math.abs((y - yc) / hh));
      const shape = Math.pow(Math.max(0, 1 - Math.pow(v, n)), 1 / n);
      return hw * shape * widthScale(y);
    }
  }
  return 0.78;
}

/** roof height at a station z */
function cabinTop(z) {
  const S = CABIN_STATIONS;
  if (z <= S[0].z) return S[0].y1;
  if (z >= S[S.length - 1].z) return S[S.length - 1].y1;
  for (let i = 0; i < S.length - 1; i++) {
    if (z >= S[i].z && z <= S[i + 1].z) {
      const t = (z - S[i].z) / (S[i + 1].z - S[i].z);
      return S[i].y1 + (S[i + 1].y1 - S[i].y1) * t;
    }
  }
  return 1.46;
}

/* ------------------------------------------------------------------ */
/* small builders                                                      */
/* ------------------------------------------------------------------ */

function quad(BABYLON, name, corners, scene) {
  const positions = [];
  for (const c of corners) positions.push(c.x, c.y, c.z);
  const indices = [0, 1, 2, 0, 2, 3];
  // one normal for the whole quad: per-triangle normals put a visible
  // diagonal seam across every pane of glass
  const ax = corners[1].x - corners[0].x;
  const ay = corners[1].y - corners[0].y;
  const az = corners[1].z - corners[0].z;
  const bx = corners[3].x - corners[0].x;
  const by = corners[3].y - corners[0].y;
  const bz = corners[3].z - corners[0].z;
  let nx = ay * bz - az * by;
  let ny = az * bx - ax * bz;
  let nz = ax * by - ay * bx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len; ny /= len; nz /= len;
  const normals = [nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz];
  const uvs = [0, 0, 1, 0, 1, 1, 0, 1];
  const mesh = new BABYLON.Mesh(name, scene);
  const vd = new BABYLON.VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.uvs = uvs;
  vd.applyToMesh(mesh, false);
  return mesh;
}

/**
 * A strip laid on the side of the lower shell, following its curve in z.
 * Used for the checker band, the rocker trim and the door seams.
 */
function sideStrip(BABYLON, name, { z0, z1, y0, y1, steps = 14, offset = 0.004, side = 1 }, scene) {
  const positions = [];
  const indices = [];
  const uvs = [];
  const N = steps;
  for (let i = 0; i <= N; i++) {
    const z = z0 + ((z1 - z0) * i) / N;
    for (let k = 0; k < 2; k++) {
      const y = k === 0 ? y0 : y1;
      positions.push(side * (bodySideX(z, y) + offset), y, z);
      uvs.push(i / N, k);
    }
  }
  for (let i = 0; i < N; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    if (side > 0) indices.push(a, c, d, a, d, b);
    else indices.push(a, d, c, a, b, d);
  }
  const normals = [];
  BABYLON.VertexData.ComputeNormals(positions, indices, normals);
  const mesh = new BABYLON.Mesh(name, scene);
  const vd = new BABYLON.VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.uvs = uvs;
  vd.applyToMesh(mesh, false);
  return mesh;
}

function box(BABYLON, scene, name, w, h, d, x, y, z) {
  const m = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
  m.position.set(x, y, z);
  return m;
}

function checkerTexture(BABYLON, scene) {
  // b311: mipmaps مطلوبة — من غيرها الشطرنج بيرعش ويبان لمعة بيضا على بعد ١٠ متر
  const t = new BABYLON.DynamicTexture("checker", { width: 1024, height: 128 }, scene, true);
  const ctx = t.getContext();
  const cell = 32;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 32; x++) {
      ctx.fillStyle = (x + y) % 2 ? COLORS.checkerDark : COLORS.checkerLight;
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  t.update();
  t.wrapU = BABYLON.Texture.WRAP_ADDRESSMODE;
  t.uScale = 3;
  return t;
}

function textTexture(BABYLON, scene, name, text, { w = 256, h = 128, bg = COLORS.sign, fg = "#141414", size = 62, border = false, hmirror = true } = {}) {
  const t = new BABYLON.DynamicTexture(name, { width: w, height: h }, scene, false);
  const ctx = t.getContext();
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  // a dynamic texture lands on the mesh upside down; draw the lettering
  // pre-flipped so it reads the right way up
  ctx.save();
  // اللافتات اللي بتتقري من بره (زي لافتة السقف) بتتكتب عادي، والبلاكة بتتعكس
  if (hmirror) { ctx.translate(w, h); ctx.scale(-1, -1); }
  if (border) {
    ctx.strokeStyle = "#1b1b1b";
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  }
  ctx.fillStyle = fg;
  ctx.font = `bold ${size}px system-ui, "Segoe UI", Tahoma, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, w / 2, h / 2 + 2);
  ctx.restore();
  t.update();
  return t;
}

function wheel(BABYLON, scene, mat, name) {
  const P = TAXI_DIMS;
  const root = new BABYLON.TransformNode(name, scene);
  root.rotationQuaternion = new BABYLON.Quaternion(0, 0, 0, 1);

  const parts = [];
  const add = (m) => {
    m.parent = root;
    parts.push(m);
    return m;
  };

  const tyre = add(
    BABYLON.MeshBuilder.CreateCylinder(
      name + "-tyre",
      { height: P.wheelWidth, diameter: P.wheelRadius * 2, tessellation: 24 },
      scene
    )
  );
  tyre.rotation.z = Math.PI / 2;
  tyre.material = mat.tyre;

  // sidewall shoulder so the tyre is not a flat disc
  const shoulder = add(
    BABYLON.MeshBuilder.CreateCylinder(
      name + "-shoulder",
      { height: P.wheelWidth * 0.72, diameter: P.wheelRadius * 2.06, tessellation: 24 },
      scene
    )
  );
  shoulder.rotation.z = Math.PI / 2;
  shoulder.material = mat.tyre;

  const dish = add(
    BABYLON.MeshBuilder.CreateCylinder(
      name + "-dish",
      { height: P.wheelWidth * 0.9, diameter: P.wheelRadius * 1.5, tessellation: 20 },   // b337: جوّه الكاوتش
      scene
    )
  );
  dish.rotation.z = Math.PI / 2;
  dish.material = mat.rim;

  const hub = add(
    BABYLON.MeshBuilder.CreateCylinder(
      name + "-hub",
      { height: P.wheelWidth * 0.96, diameter: P.wheelRadius * 0.44, tessellation: 12 },  // b337: جوّه الكاوتش
      scene
    )
  );
  hub.rotation.z = Math.PI / 2;
  hub.material = mat.chrome;

  for (let i = 0; i < 5; i++) {
    const spoke = add(
      BABYLON.MeshBuilder.CreateBox(
        name + "-spoke",
        { width: P.wheelWidth * 0.88, height: P.wheelRadius * 1.06, depth: 0.055 },       // b337: جوّه الكاوتش
        scene
      )
    );
    spoke.rotation.x = (i * Math.PI * 2) / 10;
    spoke.material = mat.rim;
  }

  // دمج أجزاء العجلة بالماتيريال: 9 رسمات لكل عجلة → 3 (الدمج بيحافظ على دوران العجلة)
  const mergeByMat = (list, material) => {
    if (list.length < 2) return list;
    const mm = BABYLON.Mesh.MergeMeshes(list, true, true, undefined, false, false);
    if (!mm) return list;
    mm.parent = root;
    mm.material = material;
    mm.isPickable = false;
    return [mm];
  };
  const tyreParts = parts.filter((m) => m.material === mat.tyre);
  const rimParts = parts.filter((m) => m.material === mat.rim);
  const chromeParts = parts.filter((m) => m.material === mat.chrome);
  const mergedParts = [];
  for (const [list, material] of [[tyreParts, mat.tyre], [rimParts, mat.rim], [chromeParts, mat.chrome]]) {
    for (const m of mergeByMat(list, material)) mergedParts.push(m);
  }
  return { root, meshes: mergedParts.length ? mergedParts : parts };
}

/* ------------------------------------------------------------------ */
/* the whole car                                                       */
/* ------------------------------------------------------------------ */

/**
 * Build the taxi.
 * @returns {{root, body, shell, wheels, dimensions, materials, meshes, setRideHeight, dispose}}
 */
export function buildTaxi(BABYLON, scene, opts = {}) {
  const P = TAXI_DIMS;
  const created = [];
  const track = (m) => {
    created.push(m);
    return m;
  };

  const mk = (name, hex, o = {}) => {
    const m = new BABYLON.StandardMaterial(name, scene);
    m.diffuseColor = BABYLON.Color3.FromHexString(hex);
    m.specularColor = new BABYLON.Color3(...(o.specular || [0.1, 0.1, 0.1]));
    m.specularPower = o.power || 48;
    if (o.emissive) m.emissiveColor = BABYLON.Color3.FromHexString(o.emissive);
    if (o.alpha !== undefined) m.alpha = o.alpha;
    if (o.backFaceCulling !== undefined) m.backFaceCulling = o.backFaceCulling;
    return m;
  };

  const mat = {
    body: mk("taxi-paint", opts.color || COLORS.body, { specular: [0.28, 0.28, 0.28], power: 72 }),
    glass: mk("taxi-glass", COLORS.glass, {
      specular: [0.22, 0.24, 0.26],
      power: 64,
      alpha: 0.96,
      backFaceCulling: false,
    }),
    trim: mk("taxi-trim", COLORS.trim, { specular: [0.06, 0.06, 0.06] }),
    chrome: mk("taxi-chrome", COLORS.chrome, { specular: [0.95, 0.95, 0.95], power: 160 }),
    lamp: mk("taxi-lamp", COLORS.lamp, { emissive: "#9c8f60" }),
    tail: mk("taxi-tail", COLORS.tail, { emissive: "#5a120d" }),
    indicator: mk("taxi-indicator", COLORS.indicator, { emissive: "#6a3c09" }),
    plate: mk("taxi-plate", COLORS.plate),
    tyre: mk("taxi-tyre", "#191a1c", { specular: [0.03, 0.03, 0.03] }),
    rim: mk("taxi-rim", "#8b9095", { specular: [0.55, 0.55, 0.55], power: 96 }),
    checker: mk("taxi-checker", "#ffffff"),
    sign: mk("taxi-sign", "#ffffff", { emissive: "#3a3830" }),
    signSide: mk("taxi-sign-side", "#ffffff", { emissive: "#3a3830" }),
  };
  mat.checker.diffuseTexture = checkerTexture(BABYLON, scene);
  // b311: الشريط بيعدّي على الوش والضهر كمان، والوش/الضهر اتجاههم عكس الجناب —
  // من غير double-sided واحد منهم بيختفي حسب اتجاه الكاميرا.
  mat.checker.backFaceCulling = false;
  mat.checker.emissiveColor = new BABYLON.Color3(0.1, 0.1, 0.1);
  // b321: اللوحة بتتبدّل مع اللغة — كانت «تاكسي» عربي في الوضع الإنجليزي.
  // (الملف مابيستوردش i18n؛ بنقرا اللغة من documentElement.lang اللي i18n بيحطه)
  const signLabel = () => opts.signText || ((typeof document !== 'undefined' && document.documentElement && /^en/i.test(document.documentElement.lang || '')) ? 'TAXI' : 'تاكسي');
  const signTex = textTexture(BABYLON, scene, "sign", signLabel(), {
    hmirror: false,
    w: 512,
    h: 160,
    size: 112,
  });
  // b319: الفليب لازم يتحط على التكستشر **قبل** تركيبه على المادة، وإلا مابيسريش.
  // الاتنين (الوش القدام والخلفي) بيقروا صح بيه — اتأكد بصورة من az=0 وaz=180.
  signTex.uScale = -1;
  signTex.uOffset = 1;
  mat.sign.diffuseTexture = signTex;
  try {
    document.addEventListener('ct4:lang', () => {
      const tx = textTexture(BABYLON, scene, 'sign', signLabel(), { hmirror: false, w: 512, h: 160, size: 112 });
      tx.anisotropicFilteringLevel = 8; tx.uScale = -1; tx.uOffset = 1;
      mat.sign.diffuseTexture = tx; mat.sign.emissiveTexture = tx;
    });
  } catch (e) {}
  // لافتة السقف مش متأثرة بالإضاءة: على 390 كانت بتطلع بلوك غامق مش مقروء
  mat.sign.diffuseTexture.anisotropicFilteringLevel = 8;
  mat.sign.diffuseColor = new BABYLON.Color3(0, 0, 0);
  mat.sign.emissiveTexture = mat.sign.diffuseTexture;
  mat.sign.emissiveColor = new BABYLON.Color3(1, 1, 1);
  mat.sign.specularColor = new BABYLON.Color3(0, 0, 0);
  // b318: الوش اللي بيبص للكاميرا كان بيتشال بالـbackface culling (اتجاه الرؤوس
  // معاكس للكاميرا على جنب واحد)، فكان بيبان الصندوق فاضي. لوح اللوحة مسطح
  // ورقيق فمفيش ضرر إنه يترسم من الوشين.
  mat.sign.backFaceCulling = false;
  mat.plateTex = mk("taxi-plate-tex", "#ffffff");
  mat.plateTex.diffuseTexture = textTexture(BABYLON, scene, "plate", opts.plate || "7345", {
    w: 320,
    h: 96,
    size: 58,
    border: true,
  });

  // the game can hand in its own PBR materials (paint, glass, chrome...) and
  // keep the model's shapes; anything not supplied stays StandardMaterial
  if (opts.materials) {
    for (const [key, m] of Object.entries(opts.materials)) {
      if (m && mat[key] !== undefined) mat[key] = m;
    }
  }

  /* ---- nodes: root (world) → body (centre of mass) → shell (ground frame) ---- */
  const root = new BABYLON.TransformNode("taxi-root", scene);
  root.rotationQuaternion = new BABYLON.Quaternion(0, 0, 0, 1);

  const body = new BABYLON.TransformNode("taxi-body", scene);
  body.rotationQuaternion = new BABYLON.Quaternion(0, 0, 0, 1);
  body.parent = root;

  const shell = new BABYLON.TransformNode("taxi-shell", scene);
  shell.parent = body;
  const ride = opts.rideHeight ?? P.rideHeight;
  shell.position.y = -ride;

  const attach = (m) => {
    m.parent = shell;
    track(m);
    return m;
  };

  /* ---- shell ---- */
  const lower = attach(loft(BABYLON, "taxi-lower", BODY_STATIONS, 28, scene));
  lower.material = mat.body;
  lower.receiveShadows = true;

  const cabin = attach(loft(BABYLON, "taxi-cabin", CABIN_STATIONS, 28, scene));
  cabin.material = mat.body;
  cabin.receiveShadows = true;

  /* ---- b314: قاع العربية ----
     القشرة مفتوحة من تحت، فكان بيبان أرض/بلاط من جوّه العربية كأنه صندوق
     طالع منها. صفيحة غامقة تقفل القاع — نفس ماتيريال الـtrim، بتتدمج معاه
     فمفيش draw call زيادة. */
  /* b336: ده كان العمود الأفقي الغامق اللي بيبان بين العجلتين من ورا — صندوق
     بعرض المسار كله (١٫٥٢) على ارتفاع مركز العجل. ضيّقناه لجوه العجل ورفعناه.
     b339: جربنا ننزّله ونوسّعه عشان يقفل خط النظر لكاوتش العجل الخلفي من كاميرا
     واطية — القياس أثبت إن ده مستحيل: عند y=0.26 و0.21 الكاوتش لسه باين، وعند
     y=0.16 الكاوتش بيختفي بس الصندوق نفسه بيبان كعمود غامق بعرض العربية من ورا.
     فرجعناه لقيمته اللي مقفولة من b336. */
  const floorPan = attach(box(BABYLON, scene, "floor-pan", 1.30, 0.06, 3.30, 0, 0.34, -0.02));
  floorPan.material = mat.trim;

  /* ---- glass ---- */
  const gw = 0.032; // b329: كان ٠٫٠١ — القشرة كانت بتطل من ورا الإزاز كتلاتات بيضا

  /**
   * A screen laid exactly on the greenhouse surface: both ends come off the
   * same roofline the loft was built from, then the quad is pushed out along
   * the surface normal so it cannot sink into the shell.
   */
  const screen = (name, z0, z1, w0, w1) => {
    const y0 = cabinTop(z0);
    const y1 = cabinTop(z1);
    const dz = z1 - z0;
    const dy = y1 - y0;
    const L = Math.hypot(dz, dy) || 1;
    // outward normal in the z/y plane: the screen faces whichever end it is at
    const nzFixed = (z1 > 0 ? 1 : -1) * Math.abs(dy / L);
    const ny = Math.abs(dz / L);
    const o = 0.012;
    const q = attach(
      quad(
        BABYLON,
        name,
        [
          { x: -w0, y: y0 + ny * o, z: z0 + nzFixed * o },
          { x: w0, y: y0 + ny * o, z: z0 + nzFixed * o },
          { x: w1, y: y1 + ny * o, z: z1 + nzFixed * o },
          { x: -w1, y: y1 + ny * o, z: z1 + nzFixed * o },
        ],
        scene
      )
    );
    q.material = mat.glass;
    return q;
  };

  screen("windscreen", 0.90, 0.34, 0.70, 0.655);
  screen("rear-screen", -1.09, -0.68, 0.685, 0.645);

  /**
   * Side glass. Each pane is the quadrilateral between two pillars: a flat
   * sill along the beltline, the pillar rake at each end, and the roof rail
   * along the top. Sizing the top edge off cabinTop() instead of a fixed
   * height is what keeps the pane on the body instead of inside it.
   */
  for (const s of [-1, 1]) {
    // A pane is a strip along z: flat sill at the beltline, top edge hanging
    // off the same roofline the loft uses. Hand-picked corner heights let the
    // shell poke through the glass; sampling the roof does not.
    const pane = (name, z0, z1, sillY) => {
      const N = 16;
      const positions = [];
      const indices = [];
      const uvs = [];
      let cols = 0;
      for (let i = 0; i <= N; i++) {
        const z = z0 + ((z1 - z0) * i) / N;
        const top = Math.min(1.375, cabinTop(z) - 0.03);
        if (top < sillY + 0.02) continue;
        for (const y of [sillY, top]) {
          positions.push(s * (cabinSideX(z, y) + gw), y, z);
          uvs.push(i / N, y === sillY ? 0 : 1);
        }
        cols++;
      }
      for (let i = 0; i < cols - 1; i++) {
        const a = i * 2;
        if (s > 0) indices.push(a, a + 2, a + 3, a, a + 3, a + 1);
        else indices.push(a, a + 3, a + 2, a, a + 1, a + 3);
      }
      const normals = [];
      BABYLON.VertexData.ComputeNormals(positions, indices, normals);
      const mesh = new BABYLON.Mesh(name, scene);
      const vd = new BABYLON.VertexData();
      vd.positions = positions;
      vd.indices = indices;
      vd.normals = normals;
      vd.uvs = uvs;
      vd.applyToMesh(mesh, false);
      attach(mesh).material = mat.glass;
    };
    pane("front-door-glass", 0.02, 0.74, 1.0);
    pane("rear-door-glass", -0.98, -0.10, 1.0);
  }

  /* ---- window surrounds: the dark line along the base of the glass ---- */
  for (const s of [-1, 1]) {
    for (const [z0, z1] of [
      [0.04, 0.62],
      [-0.64, -0.08],
      [-0.94, -0.66],
    ]) {
      const N = 6;
      const positions = [];
      const indices = [];
      const uvs = [];
      for (let i = 0; i <= N; i++) {
        const z = z0 + ((z1 - z0) * i) / N;
        for (const y of [0.985, 1.012]) {
          positions.push(s * (cabinSideX(z, y) + 0.008), y, z);
          uvs.push(i / N, 0);
        }
      }
      for (let i = 0; i < N; i++) {
        const a = i * 2;
        if (s > 0) indices.push(a, a + 2, a + 3, a, a + 3, a + 1);
        else indices.push(a, a + 3, a + 2, a, a + 1, a + 3);
      }
      const normals = [];
      BABYLON.VertexData.ComputeNormals(positions, indices, normals);
      const strip = new BABYLON.Mesh("window-sill", scene);
      const vd = new BABYLON.VertexData();
      vd.positions = positions;
      vd.indices = indices;
      vd.normals = normals;
      vd.uvs = uvs;
      vd.applyToMesh(strip, false);
      attach(strip).material = mat.trim;
    }
  }

  /* ---- trim on the doors ---- */
  for (const s of [-1, 1]) {
    // the checker band: the one thing that says "Cairo taxi" from 30 m
    // b314: الشريط quad مسطح رأسي بارتفاع ثابت 0.56–0.78 على خط واحد، بعيد
    // ٢٠مم لبرّه عن سطح الجسم — مستوي، مش تابع لانحناء الجنب، فمستحيل يتلوّى.
    const bx = s * 0.872;
    const zF = 1.66, zR = -1.66, yLo = 0.56, yHi = 0.78;
    const band = attach(s > 0
      ? quad(BABYLON, "checker-band", [
          { x: bx, y: yLo, z: zF }, { x: bx, y: yLo, z: zR },
          { x: bx, y: yHi, z: zR }, { x: bx, y: yHi, z: zF }], scene)
      : quad(BABYLON, "checker-band", [
          { x: bx, y: yLo, z: zR }, { x: bx, y: yLo, z: zF },
          { x: bx, y: yHi, z: zF }, { x: bx, y: yHi, z: zR }], scene));
    band.material = mat.checker;

  /* b311 — الشريط على الضهر والوش.
     كاميرا اللعب بتقعد ورا العربية، فالشريط اللي على الجناب (اللي بيقول
     «تاكسي قاهرة») مش بيتشاف غير لما تلف. بنكمّل الشريط حوالين العربية
     بنفس الماتيريال ونفس التكستشر: بيتدمج مع شريط الجناب في نفس الـmesh،
     فمفيش draw call جديد ولا تكستشر جديد. */
  for (const end of [-1, 1]) {
    const z = end < 0 ? -2.168 : 2.162;
    const xw = 0.745;
    // b313: نفس ارتفاع شريط الجناب بالظبط (0.58..0.80) — الشريط بيلف العربية
    // على نفس الخط، والشبكة بقت ~٩×١١ سم زي الجنب مش ١٩ سم خشن.
    const y0 = 0.58, y1 = 0.80;
    const corners = end < 0
      ? [{ x: xw, y: y0, z }, { x: -xw, y: y0, z }, { x: -xw, y: y1, z }, { x: xw, y: y1, z }]
      : [{ x: -xw, y: y0, z }, { x: xw, y: y0, z }, { x: xw, y: y1, z }, { x: -xw, y: y1, z }];
    const endBand = attach(quad(BABYLON, "checker-band-end", corners, scene));
    endBand.material = mat.checker;
    // نفس كثافة المربعات اللي على الجنب (حوالي ١١ سم للمربع) — من غير كده
    // الـUV الافتراضي بيحط ٣٢ مربع في ١.٥ متر فتطلع زحمة مش بتتقري على الموبايل
    endBand.setVerticesData("uv", [0, 0, 0.5, 0, 0.5, 1, 0, 1]);
  }

    /* b757 (المالك): التاكسي كان بيقرا «أبيض ملسا» من بعيد — ضفنا خطّين أسود على
       الجناب فوق الشريط المتحرك، ورقم على الباب قدام. نفس أسلوب تاكسي القاهرة. */
    const stripeMat = mk('taxi-stripe-mat', COLORS.trim);
    stripeMat.backFaceCulling = false;   // b758: الـquad ممكن يتلف للداخل — من غير كده مش بيبان
    for (const sd of [-1, 1]) {
      // b757: الخطوط والرقم لازم يقعوا على سطح الجنب نفسه — قسنا نص عرض الجسم
      // عند الارتفاع ده على طول العربية وخدنا أكبر قيمة + ٢٠مم برّه.
      const sideX = (yMid) => {
        let m = 0;
        for (let z = -1.6; z <= 1.6; z += 0.1) { const v = bodySideX(z, yMid); if (v > m) m = v; }
        return sd * (m + 0.022);
      };
      const xr = sideX(0.90);
      for (const yy of [[0.815, 0.855], [0.875, 0.915]]) {
        const yLo = yy[0], yHi = yy[1];
        const cs = sd > 0
          ? [{ x: xr, y: yLo, z: 1.66 }, { x: xr, y: yLo, z: -1.66 }, { x: xr, y: yHi, z: -1.66 }, { x: xr, y: yHi, z: 1.66 }]
          : [{ x: xr, y: yLo, z: -1.66 }, { x: xr, y: yLo, z: 1.66 }, { x: xr, y: yHi, z: 1.66 }, { x: xr, y: yHi, z: -1.66 }];
        attach(quad(BABYLON, 'taxi-stripe', cs, scene)).material = stripeMat;
      }
      const numMat = mk('taxi-doornum' + (sd > 0 ? 'L' : 'R'), '#ffffff');
      numMat.diffuseTexture = textTexture(BABYLON, scene, 'doornum' + (sd > 0 ? 'L' : 'R'), opts.plate || '7345',
        { w: 128, h: 96, bg: COLORS.plate, fg: '#141414', size: 58, hmirror: sd < 0 });
      numMat.emissiveColor = new BABYLON.Color3(0.07, 0.07, 0.07);
      numMat.backFaceCulling = false;
      const xn = sideX(1.02), zA = 1.05, zB = 0.45;
      const dc = sd > 0
        ? [{ x: xn, y: 0.93, z: zA }, { x: xn, y: 0.93, z: zB }, { x: xn, y: 1.06, z: zB }, { x: xn, y: 1.06, z: zA }]
        : [{ x: xn, y: 0.93, z: zB }, { x: xn, y: 0.93, z: zA }, { x: xn, y: 1.06, z: zA }, { x: xn, y: 1.06, z: zB }];
      attach(quad(BABYLON, 'taxi-doornum', dc, scene)).material = numMat;
    }

    // black rocker panel under the doors
    const rocker = attach(
      sideStrip(
        BABYLON,
        "rocker",
        { z0: -1.78, z1: 1.80, y0: 0.235, y1: 0.30, steps: 20, offset: 0.003, side: s },
        scene
      )
    );
    rocker.material = mat.trim;

    // door shut lines
    for (const z of [0.02, -0.66, -1.02]) {
      const seam = attach(
        sideStrip(
          BABYLON,
          "seam",
          { z0: z - 0.006, z1: z + 0.006, y0: 0.31, y1: 0.92, steps: 2, offset: 0.005, side: s },
          scene
        )
      );
      seam.material = mat.trim;
    }

    // door handles
    for (const z of [0.30, -0.30]) {
      const h = attach(box(BABYLON, scene, "handle", 0.035, 0.05, 0.19, 0, 0.90, z));
      h.position.x = s * (bodySideX(z, 0.90) + 0.02);
      h.material = mat.chrome;
    }

    // mirrors on short stalks, at the base of the A pillar
    const stalk = attach(box(BABYLON, scene, "mirror-stalk", 0.20, 0.035, 0.035, 0, 1.02, 0.80));
    stalk.position.x = s * (cabinSideX(0.80, 1.02) + 0.09);
    stalk.material = mat.trim;
    const mir = attach(box(BABYLON, scene, "mirror", 0.05, 0.12, 0.16, 0, 1.02, 0.78));
    mir.position.x = s * (cabinSideX(0.80, 1.02) + 0.17);
    mir.material = mat.trim;
  }

  /* ---- bumpers, lamps, grille, plates ---- */
  for (const end of [1, -1]) {
    const z = end > 0 ? 2.10 : -2.10;
    const bar = attach(box(BABYLON, scene, end > 0 ? "front-bumper" : "rear-bumper", P.width * 0.9, 0.13, 0.12, 0, 0.52, z));
    bar.material = mat.trim;
    const rail = attach(box(BABYLON, scene, "bumper-rail", P.width * 0.9, 0.035, 0.13, 0, 0.60, z));
    rail.material = mat.chrome;
    for (const s2 of [-1, 1]) {
      const wrap = attach(box(BABYLON, scene, "bumper-wrap", 0.05, 0.13, 0.30, s2 * P.width * 0.44, 0.52, z - end * 0.10));
      wrap.material = mat.trim;
    }
  }

  // grille
  const grille = attach(box(BABYLON, scene, "grille", 0.86, 0.20, 0.06, 0, 0.74, 2.145));
  grille.material = mat.trim;
  for (let i = 0; i < 5; i++) {
    const bar = attach(box(BABYLON, scene, "grille-bar", 0.84, 0.012, 0.075, 0, 0.665 + i * 0.037, 2.148));
    bar.material = mat.chrome;
  }

  for (const s of [-1, 1]) {
    // headlamps: round, sitting in the front panel
    const hl = attach(
      BABYLON.MeshBuilder.CreateCylinder(
        "headlamp",
        { height: 0.06, diameter: 0.20, tessellation: 20 },
        scene
      )
    );
    hl.rotation.x = Math.PI / 2;
    hl.position.set(s * 0.60, 0.755, 2.15);
    hl.material = mat.lamp;

    const ring = attach(
      BABYLON.MeshBuilder.CreateTorus("lamp-ring", { diameter: 0.21, thickness: 0.025, tessellation: 20 }, scene)
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(s * 0.60, 0.755, 2.155);
    ring.material = mat.chrome;

    // indicators
    const ind = attach(box(BABYLON, scene, "indicator", 0.15, 0.09, 0.04, s * 0.60, 0.605, 2.155));
    ind.material = mat.indicator;

    // tail lamps
    const tl = attach(box(BABYLON, scene, "taillight", 0.30, 0.17, 0.06, s * 0.55, 0.76, -2.15));
    tl.material = mat.tail;
    const tlr = attach(box(BABYLON, scene, "taillight-rim", 0.33, 0.20, 0.04, s * 0.55, 0.76, -2.135));
    tlr.material = mat.chrome;

    // reversing lamp
    const rev = attach(box(BABYLON, scene, "reverse-lamp", 0.10, 0.10, 0.05, s * 0.30, 0.70, -2.15));
    rev.material = mat.plate;
  }

  // plates
  const fp = attach(
    quad(
      BABYLON,
      "front-plate",
      [
        { x: -0.22, y: 0.485, z: 2.205 },
        { x: 0.22, y: 0.485, z: 2.205 },
        { x: 0.22, y: 0.615, z: 2.205 },
        { x: -0.22, y: 0.615, z: 2.205 },
      ],
      scene
    )
  );
  fp.material = mat.plateTex;
  const rp = attach(
    quad(
      BABYLON,
      "rear-plate",
      [
        { x: 0.22, y: 0.44, z: -2.182 },
        { x: -0.22, y: 0.44, z: -2.182 },
        { x: -0.22, y: 0.56, z: -2.182 },
        { x: 0.22, y: 0.56, z: -2.182 },
      ],
      scene
    )
  );
  rp.material = mat.plateTex;

  /* ---- roof sign ---- */
  // b318: اللوحة بقت ميش واحد. الصندوق نفسه شايل النص على وشّه القدام والخلف
  // (faceUV على مادة `mat.sign`)، بدل لوحين مسطحين كانوا على z = 0.02 ± 0.096
  // وصندوق على z = -0.28 — اللوحين دول كانوا بيتحجبوا جوّه/ورا الصندوق ومحدش
  // شافهم. كمان شيلنا `sign-base`: كان بيلمس السقف في مكان مش مكان الصندوق.
  const signBox = attach(box(BABYLON, scene, "sign-box", 0.80, 0.34, 0.26, 0, 1.578, 0.02));
  signBox.material = mk("taxi-sign-blank", "#f4f1e8");
  // النص على لوحين مسطحين برّه الصندوق بـ٢٥مم. ٦مم مكانوش كافيين: الـdepth
  // buffer (خصوصًا على swiftshader) كان بيخلي الصندوق يكسب المعركة ويغطي النص.
  for (const sgn of [-1, 1]) {
    const zz = 0.02 + sgn * 0.145;   // b333: الصندوق بقى ٠٫٢٦ عمق (نص ٠٫١٣) فالنص كان جوّاه واتشال
    const x0 = sgn > 0 ? -0.37 : 0.37;
    const x1 = -x0;
    const face = attach(
      quad(BABYLON, "sign-face", [
        { x: x0, y: 1.435, z: zz },
        { x: x1, y: 1.435, z: zz },
        { x: x1, y: 1.765, z: zz },
        { x: x0, y: 1.765, z: zz },
      ], scene)
    );
    face.material = mat.sign;
  }

  // b331: جنب اللافتة — النص بيتكسر على ٢٦ سم (الحروف بتبان مدوّرة)، فبدل
  // كلمة مشوّهة حطينا شريط أفقي غامق على الوشين: علامة بصرية نظيفة بتتقري من بعيد.
  for (const sgn of [-1, 1]) {
    const x = sgn * 0.402;
    // الشريط بارز ٥ مم بره وش الجانب — نفس المستوى كان بيعمل z-fighting ويخفيه
    const bx = sgn * 0.407;
    const band = [
      { x: bx, y: 1.585, z: 0.02 - 0.132 },
      { x: bx, y: 1.585, z: 0.02 + 0.132 },
      { x: bx, y: 1.655, z: 0.02 + 0.132 },
      { x: bx, y: 1.655, z: 0.02 - 0.132 },
    ];
    // b333: وش الجانب نفسه بمادة بيضا بانبعاث خفيف زي وش القدام بالظبط —
    // مادة الصندوق المطفية كانت بتخلي الجنب بيج غامق في الضل.
    const side = [
      { x, y: 1.44, z: 0.02 - 0.132 },
      { x, y: 1.44, z: 0.02 + 0.132 },
      { x, y: 1.76, z: 0.02 + 0.132 },
      { x, y: 1.76, z: 0.02 - 0.132 },
    ];
    attach(quad(BABYLON, "sign-side-face", side, scene)).material = mat.signSide;
    attach(quad(BABYLON, "sign-side-face-b", side.slice().reverse(), scene)).material = mat.signSide;
    attach(quad(BABYLON, "sign-band", band, scene)).material = mat.trim;
    attach(quad(BABYLON, "sign-band-b", band.slice().reverse(), scene)).material = mat.trim;
  }

  /* ---- exhaust ---- */
  const pipe = attach(
    BABYLON.MeshBuilder.CreateCylinder("exhaust", { height: 0.18, diameter: 0.065, tessellation: 10 }, scene)
  );
  pipe.rotation.x = Math.PI / 2;
  pipe.position.set(-0.52, 0.36, -2.16);
  pipe.material = mat.chrome;

  /* ---- wheel arches: a dark well so the wheels sit in the body, not under it ---- */
  for (const [s, z] of [
    [1, P.frontAxleZ],
    [-1, P.frontAxleZ],
    [1, P.rearAxleZ],
    [-1, P.rearAxleZ],
  ]) {
    const disc = attach(
      BABYLON.MeshBuilder.CreateDisc("arch", { radius: 0.355, tessellation: 28 }, scene)
    );
    disc.rotation.y = (s * Math.PI) / 2;
    /* b336: كان على ٠٫٩٠٥ — بره أوسع نقطة في الجسم بـ٥٫٥ سم، فالعجل كان بيبان
       مركّب على ذراع بارزة. بقى ٠٫٨٦٨ = حرف الرفرف ٢ سم بره البودي. */
    disc.position.set(s * 0.868, 0.33, z);
    disc.material = mat.trim;
  }

  /* ---- wheels ---- */
  const wheelSet = [
    wheel(BABYLON, scene, mat, "wheel-front-left"),
    wheel(BABYLON, scene, mat, "wheel-front-right"),
    wheel(BABYLON, scene, mat, "wheel-rear-left"),
    wheel(BABYLON, scene, mat, "wheel-rear-right"),
  ];
  const wheels = wheelSet.map((w) => w.root);
  for (const w of wheels) w.parent = root;

  /* ---- merge the static shell into one mesh per material ----
   * ~100 separate meshes cost ~100 draw calls per render pass (twice with the
   * shadow map). Merging by material takes the whole car down to about a dozen
   * without changing a single pixel. The wheels stay separate: they move.
   */
  let shellMeshes = created.slice();
  if (opts.merge !== false) {
    // MergeMeshes bakes world matrices, and the shell carries the -rideHeight
    // offset — park it at identity first or the merged car sinks by 0.56 m.
    const rideOffset = shell.position.y;
    shell.position.y = 0;
    const byMaterial = new Map();
    for (const m of created) {
      if (!m.material || m.getTotalVertices() === 0) continue;
      const key = m.material.name;
      if (!byMaterial.has(key)) byMaterial.set(key, []);
      byMaterial.get(key).push(m);
    }
    // b317: ميش اللي مش بيتدمج (مادة لوحده، زي `sign-box` بمادة `taxi-sign-blank`)
    // لازم يفضل موضعه زي ما الكود حطه. قبل كده كنا بنصفّر transform **كل** اللي
    // في القايمة، فالصندوق كان بيرجع لأصل الـshell ويقع تحت العربية (world y
    // 0.04–0.38 بدل 1.6). اللي بيتدمج بس هو اللي matrices بتاعته اتحرقت في
    // الرؤوس، فهو اللي محتاج transform صفري.
    const merged = [];
    for (const [, group] of byMaterial) {
      if (group.length < 2) {
        merged.push({ m: group[0], baked: false });
        continue;
      }
      const one = BABYLON.Mesh.MergeMeshes(group, true, true, undefined, false, false);
      if (one) merged.push({ m: one, baked: true });
      else for (const g of group) merged.push({ m: g, baked: false });
    }
    for (const e of merged) {
      e.m.parent = shell;
      if (!e.baked) continue;
      e.m.position.set(0, 0, 0);
      e.m.rotationQuaternion = new BABYLON.Quaternion(0, 0, 0, 1);
      e.m.rotation.set(0, 0, 0);
      e.m.scaling.set(1, 1, 1);
    }
    shellMeshes = merged.map((e) => e.m);
    shell.position.y = rideOffset;
  }

  /* ---- b318: اللوحة على السقف بالقياس، مش برقم ثابت ----
   * رقم ثابت بيطير أول ما السقف يتغيّر (حصل في b315 وb317). بنقرا أعلى رأس
   * في ميش الجسم (مادة taxiPaint) جوّه مساحة اللوحة نفسها — دي سطح السقف
   * تحت الصندوق بالظبط — ونحط قاعدة الصندوق عليه.
   */
  const SIGN_Z = 0.02, SIGN_H = 0.34, SIGN_HALF_Z = 0.14;
  let roofTop = null;
  for (const m of shellMeshes) {
    if (!m.material || m.material.name !== 'taxiPaint') continue;
    const p = m.getVerticesData('position');
    if (!p) continue;
    // الرؤوس في مساحة الـshell: الدمج حرق الـmatrix والـshell كان على صفر
    for (let i = 0; i < p.length; i += 3) {
      const z = p[i + 2];
      if (z < SIGN_Z - SIGN_HALF_Z || z > SIGN_Z + SIGN_HALF_Z) continue;
      const y = p[i + 1];
      if (roofTop === null || y > roofTop) roofTop = y;
    }
  }
  if (roofTop !== null) {
    signBox.position.set(0, roofTop + SIGN_H / 2, SIGN_Z);   // قاعدة الصندوق = سطح السقف
    const signFaces = shellMeshes.find((m) => m.name.indexOf('sign-face') === 0);
    if (signFaces) signFaces.position.y = roofTop - 1.435;   // والنص بيتزحزح معاه
    signBox.metadata = { roofTop: +roofTop.toFixed(3), signZ: SIGN_Z, signH: SIGN_H };
  }

  const meshes = [...shellMeshes, ...wheelSet.flatMap((w) => w.meshes)];

  return {
    root,
    body,
    shell,
    wheels,
    dimensions: P,
    materials: mat,
    meshes,
    /** the physics ride height can differ per profile — keep the shell on the road */
    setRideHeight(h) {
      shell.position.y = -h;
    },
    dispose() {
      for (const m of meshes) m.dispose();
      for (const w of wheels) w.dispose();
      root.dispose();
      body.dispose();
      shell.dispose();
      for (const k of Object.keys(mat)) mat[k].dispose();
    },
  };
}

/**
 * Place the four wheel nodes from the vehicle's own transforms.
 * Call it right after car.syncVisual(taxi.body) every frame.
 */
export function applyWheelTransforms(BABYLON, car, wheelNodes) {
  const t = car.wheelTransforms();
  const q = car.body.rotation();
  const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z));
  for (let i = 0; i < wheelNodes.length; i++) {
    const node = wheelNodes[i];
    const w = t[i];
    node.position.set(w.position.x, w.position.y, w.position.z);
    node.rotationQuaternion = BABYLON.Quaternion.RotationYawPitchRoll(yaw + w.steer, w.spin, 0);
  }
}
