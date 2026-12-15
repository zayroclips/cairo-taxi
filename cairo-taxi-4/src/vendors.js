// باعة الشارع المصريين + موتوسيكلات الدليفري — كلهم على الرصيف، بره حارات الشارع،
// عشان أي مسار توصيل (routeFor) بيمشي في الحارة فمش بيقابلهم أبدًا.
// الشكل من الشارع المصري: عربية فول وطعمية، شواية ذرة، عربية فاكهة، عربية شاي،
// وكبدة — كلها صندوق خشب + مظلة قماش مخططة + لوحة صغيرة، وأقل عدد ممكن من الأوجه.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Geo } from './stations.js';
import { STREETS } from './city.js';

const C = {
  wood: [0.74, 0.56, 0.34], woodDark: [0.52, 0.38, 0.23],
  steel: [0.72, 0.74, 0.76], dark: [0.12, 0.13, 0.15],
  red: [0.72, 0.16, 0.14], green: [0.16, 0.46, 0.24], blue: [0.16, 0.32, 0.58],
  yellow: [0.90, 0.74, 0.18], white: [0.90, 0.90, 0.88],
  orange: [0.86, 0.46, 0.12], bread: [0.80, 0.64, 0.36],
  crate: [0.62, 0.46, 0.26], glass: [0.72, 0.80, 0.82]
};

// عجلة: أسطوانة محورها X (الـGeo.cyl محوره Y، فبنعملها هنا)
function discX(G, cx, cy, cz, r, thick, seg, col) {
  const h = thick / 2;
  const ring = [];
  for (let k = 0; k < seg; k++) {
    const a = (k / seg) * Math.PI * 2;
    ring.push([cy + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  for (let k = 0; k < seg; k++) {
    const a0 = ring[k], a1 = ring[(k + 1) % seg];
    G.quad([cx - h, a0[0], a0[1]], [cx + h, a0[0], a0[1]], [cx + h, a1[0], a1[1]], [cx - h, a1[0], a1[1]], 0, a0[0] - cy, a0[1] - cz, col, null);
    G.quad([cx + h, cy, cz], [cx + h, a0[0], a0[1]], [cx + h, a1[0], a1[1]], [cx + h, cy, cz], 1, 0, 0, C.dark, null);
    G.quad([cx - h, cy, cz], [cx - h, a1[0], a1[1]], [cx - h, a0[0], a0[1]], [cx - h, cy, cz], -1, 0, 0, C.dark, null);
  }
}

// بائع بسيط
function person(G, x, z, shirt) {
  const B = (cx, cy, cz, w, h, d, c) => G.box(cx + x, cy, cz + z, w, h, d, 0, c);
  B(-0.11, 0.40, 0, 0.16, 0.80, 0.18, C.dark);
  B(0.11, 0.40, 0, 0.16, 0.80, 0.18, C.dark);
  B(0, 1.10, 0, 0.44, 0.62, 0.24, shirt);
  B(-0.26, 1.08, 0.06, 0.10, 0.52, 0.12, shirt);
  B(0.26, 1.08, 0.06, 0.10, 0.52, 0.12, shirt);
  B(0, 1.56, 0, 0.22, 0.24, 0.22, C.bread);
  B(0, 1.70, 0, 0.24, 0.06, 0.24, C.dark);
}

// عربية باعة: +Z بيبص على الشارع
function cart(G, kind) {
  const B = (cx, cy, cz, w, h, d, col) => G.box(cx, cy, cz, w, h, d, 0, col);
  const canopy = kind.canopy;
  // جسم + صندوق تحت + عجل
  B(0, 0.70, 0, 1.85, 0.86, 0.92, kind.body);
  B(0, 0.18, 0, 1.70, 0.30, 0.82, C.woodDark);
  discX(G, -0.62, 0.32, 0.34, 0.30, 0.12, 8, C.dark);
  discX(G, 0.62, 0.32, 0.34, 0.30, 0.12, 8, C.dark);
  // لوح أمامي بلون النوع (التمييز بين الباعة من بعيد)
  B(0, 0.78, 0.47, 1.60, 0.42, 0.04, kind.sign);
  // سطح + مظلة قماش مايلة على عمودين
  B(0, 1.15, 0.06, 1.95, 0.08, 1.0, kind.top);
  B(-0.82, 1.72, -0.42, 0.07, 1.15, 0.07, C.steel);
  B(0.82, 1.72, -0.42, 0.07, 1.15, 0.07, C.steel);
  // مظلة قماش مخططة (خطوط بلون النوع + أبيض)
  for (let k = 0; k < 5; k++) {
    const sx = -0.78 + k * 0.39, col = (k % 2) ? C.white : canopy;
    B(sx, 2.18, -0.34, 0.39, 0.06, 0.98, col);
    B(sx, 2.02, 0.30, 0.39, 0.06, 0.62, col);
  }
  B(0, 1.92, 0.60, 1.98, 0.14, 0.05, canopy);
  B(0, 2.28, -0.80, 0.80, 0.26, 0.05, kind.sign);
  person(G, 0.02, -0.92, kind.shirt || C.white);
  // حاجز أمامي للعرض
  B(0, 1.24, 0.44, 1.85, 0.16, 0.06, kind.body);
}

const KINDS = [
  { key: 'fuul', body: C.wood, top: C.steel, canopy: C.green, sign: C.white, shirt: C.blue,
    props: (G, B) => { G.cyl(0, 1.06, -0.16, 0.26, 0.26, 0.34, 8, C.steel); B(0, 1.14, 0.30, 0.42, 0.14, 0.34, C.bread); B(0.46, 1.10, 0.26, 0.34, 0.10, 0.30, C.bread); } },
  { key: 'corn', body: C.woodDark, top: C.dark, canopy: C.yellow, sign: C.red, shirt: C.white,
    props: (G, B) => { B(0, 1.14, -0.18, 0.86, 0.18, 0.54, C.dark); for (let k = 0; k < 3; k++) G.cyl(-0.26 + k * 0.26, 1.24, -0.18, 0.05, 0.05, 0.42, 6, C.yellow); B(0, 1.10, 0.30, 0.36, 0.10, 0.26, C.white); } },
  { key: 'fruit', body: C.wood, top: C.woodDark, canopy: C.blue, sign: C.yellow, shirt: C.orange,
    props: (G, B) => { for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) B(-0.55 + k * 0.55, 1.16 + r * 0.24, -0.12 + r * 0.06, 0.46, 0.22, 0.42, r ? C.orange : C.crate); } },
  { key: 'tea', body: C.woodDark, top: C.steel, canopy: C.red, sign: C.white, shirt: C.green,
    props: (G, B) => { B(0, 1.12, -0.20, 0.50, 0.16, 0.36, C.dark); for (let k = 0; k < 4; k++) G.cyl(-0.42 + k * 0.22, 1.06, 0.28, 0.045, 0.04, 0.13, 6, C.glass); B(0, 1.34, -0.20, 0.34, 0.26, 0.30, C.steel); } },
  { key: 'liver', body: C.wood, top: C.dark, canopy: C.white, sign: C.red, shirt: C.red,
    props: (G, B) => { B(0, 1.12, -0.16, 0.80, 0.14, 0.46, C.dark); B(0, 1.22, -0.16, 0.30, 0.06, 0.30, C.red); B(-0.55, 1.10, 0.28, 0.30, 0.10, 0.26, C.bread); } }
];

// موتوسيكل دليفري: صندوق كبير ورا
function bike(G, col) {
  const B = (cx, cy, cz, w, h, d, c) => G.box(cx, cy, cz, w, h, d, 0, c);
  B(0, 0.62, 0, 0.26, 0.26, 1.28, col);            // بدن
  B(0, 0.80, -0.20, 0.26, 0.12, 0.52, C.dark);     // كرسي
  B(0, 0.98, 0.46, 0.46, 0.06, 0.08, C.dark);      // مقود
  B(0, 1.00, 0.40, 0.08, 0.42, 0.08, C.steel);     // عمود
  B(0, 1.02, -0.52, 0.52, 0.44, 0.44, C.red);      // صندوق الدليفري
  B(0, 1.26, -0.52, 0.54, 0.05, 0.46, C.white);
  discX(G, 0, 0.32, 0.52, 0.30, 0.10, 8, C.dark);
  discX(G, 0, 0.32, -0.52, 0.30, 0.10, 8, C.dark);
}

export function createVendors(scene, opts) {
  opts = opts || {};
  const G = new Geo();
  const list = [];
  let solidN = 0;

  // ٦ شوارع، ٣ عربيات في كل شارع بالتبادل على الرصيف (٤ متر عرض) — بره الأسفلت خالص
  const streets = [2, 7, 9, 10];   // 4 شوارع × عربيتين = 8 باعة
  const ts = [0.28, 0.66];
  let k = 0;
  for (const si of streets) {
    const st = STREETS[si % STREETS.length];
    if (!st) continue;
    for (let j = 0; j < ts.length; j++) {
      const side = (j % 2 ? 1 : -1);
      const across = st.c + side * (st.w * 0.5 + 1.75);
      const along = st.from + (st.to - st.from) * ts[j];
      const x = st.axis === 'z' ? across : along;
      const z = st.axis === 'z' ? along : across;
      const yaw = st.axis === 'z' ? -side * Math.PI / 2 : (side > 0 ? Math.PI : 0);
      const cs = Math.cos(yaw), sn = Math.sin(yaw);
      const base = G.v;
      const kind = KINDS[k % KINDS.length];
      cart(G, kind);
      kind.props(G, (cx, cy, cz, w, h, d, c) => G.box(cx, cy, cz, w, h, d, 0, c));
      // تحويل للعالم
      for (let v = base; v < G.v; v++) {
        const lx = G.p[v * 3], lz = G.p[v * 3 + 2];
        G.p[v * 3] = x + lx * cs + lz * sn;
        G.p[v * 3 + 2] = z - lx * sn + lz * cs;
        const nx = G.n[v * 3], nz = G.n[v * 3 + 2];
        G.n[v * 3] = nx * cs + nz * sn;
        G.n[v * 3 + 2] = -nx * sn + nz * cs;
      }
      list.push({ x, z, yaw, kind: kind.key });
      // عجل / موتوسيكل جانب العربية
      if (k % 3 === 0) {
        const b2 = G.v;
        bike(G, k % 2 ? C.blue : C.red);
        const bx = x + (st.axis === 'z' ? 0 : 2.4), bz = z + (st.axis === 'z' ? 2.4 : 0);
        for (let v = b2; v < G.v; v++) {
          const lx = G.p[v * 3], lz = G.p[v * 3 + 2];
          G.p[v * 3] = bx + lx * 0 + lz * 1;
          G.p[v * 3 + 2] = bz - lx * 1 + lz * 0;
        }
      }
      k++;
    }
  }

  const mat = new StandardMaterial('vendMat', scene);
  mat.diffuseColor = new Color3(1, 1, 1);
  mat.specularColor = new Color3(0.04, 0.04, 0.04);
  mat.specularPower = 20;
  mat.backFaceCulling = false;
  // الرصيف اللي جنب المحلات في ضل، فالعربية بتطلع سودا. رفع بسيط للـemissive
  // بيخلي ألوانها تبان من الشارع من غير ما تبقى فسفورية.
  mat.emissiveColor = new Color3(0.30, 0.27, 0.22);
  const mesh = G.build('stVendors', scene, mat);
  if (mesh) mesh.freezeWorldMatrix();

  // تصادم: صندوق صغير لكل عربية (الرصيف مش طريق، بس العربية مش تتعدى منها)
  const R = opts.RAPIER, w = opts.world;
  if (R && w) {
    for (const s of list) {
      const rb = w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(s.x, 0.6, s.z));
      const col = w.createCollider(R.ColliderDesc.cuboid(0.95, 0.6, 0.55).setFriction(0.7), rb);
      if (opts.colliderNames) opts.colliderNames.set(col.handle, 'street vendor');
      solidN++;
    }
  }
  return { list, solidN, mesh, verts: G.v, tris: Math.round(G.i.length / 3) };
}
