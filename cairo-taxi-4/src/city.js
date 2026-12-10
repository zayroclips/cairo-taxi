// منطقة واحدة متقنة: ميدان التحرير + وسط البلد
// كل الأسماء حقيقية من القاهرة (نص فقط، بدون شعارات أو أصول محمية)
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3, Vector2, Vector4 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { asphaltTex, pavingTex, concreteTex, facadeTex, streetPlateTex, shopSignTex, shopSignAtlasTex, billboardTex, museumTex, egyptFlagTex, kioskTex, kerbTex } from './tex.js';

// ---------- الشوارع ----------
export const STREETS = [
  { id:'tahrir',   ar:'شارع التحرير',      en:'EL TAHRIR ST',    axis:'z', c:-8,  w:18, from:-170, to:170 },
  { id:'kasr',     ar:'شارع قصر النيل',    en:'KASR EL NIL ST',  axis:'z', c:96,  w:18, from:-170, to:170 },
  { id:'talaat',   ar:'شارع طلعت حرب',     en:'TALAAT HARB ST',  axis:'x', c:-104,w:16, from:-16,  to:104 },
  { id:'sherif',   ar:'شارع شريف',         en:'SHERIF ST',       axis:'x', c:-12, w:16, from:-16,  to:104 },
  { id:'gomhoreya',ar:'شارع الجمهورية',    en:'GOMHOREYA ST',    axis:'x', c:84,  w:16, from:-16,  to:104 },
  { id:'mahmoud',  ar:'شارع محمود بسيوني', en:'MAHMOUD BASSIOUNY', axis:'x', c:150, w:14, from:-16, to:104 }
];
export const SQUARE = { x0:-132, x1:-18, z0:-46, z1:46, cx:-75, cz:0 };
export const AREA = { x0:-205, x1:205, z0:-175, z1:175 };

export function streetAt(x, z) {
  // يرجع اسم أقرب شارع للعربية (لوحة الـHUD)
  for (const s of STREETS) {
    if (s.axis === 'z') {
      if (Math.abs(x - s.c) < s.w / 2 + 7 && z > s.from && z < s.to) return s;
    } else {
      if (Math.abs(z - s.c) < s.w / 2 + 7 && x > s.from && x < s.to) return s;
    }
  }
  if (x > SQUARE.x0 && x < SQUARE.x1 && z > SQUARE.z0 && z < SQUARE.z1)
    return { id:'tahrirSq', ar:'ميدان التحرير', en:'TAHRIR SQUARE' };
  return { id:'downtown', ar:'وسط البلد', en:'DOWNTOWN CAIRO' };
}

// ---------- محلات بأسماء مصرية حقيقية ----------
export const SHOPS = [
  { ar:'قهوة ريتش',        en:'CAFE RICHE',      bg:'#1d3b2a', accent:'#d4af37' },
  { ar:'جروبي',            en:'GROPPI',          bg:'#3a1d24', accent:'#e8c07d' },
  { ar:'كشري أبو طارق',    en:'ABOU TAREK',      bg:'#7a1f1f', accent:'#f2c14e' },
  { ar:'مطعم فلفلة',       en:'FELFELA',         bg:'#2c4a1e', accent:'#e0b64a' },
  { ar:'صيدلية العزبي',    en:'EL EZABY PHARMACY', bg:'#0f3f6b', accent:'#7ec8ff' },
  { ar:'مكتبة مدبولي',     en:'MADBOULY BOOKSHOP', bg:'#2a2340', accent:'#c9a7ff' },
  { ar:'أبو عوف',          en:'ABOU AUF',        bg:'#5a2b10', accent:'#ffca7a' },
  { ar:'سينما مترو',       en:'METRO CINEMA',    bg:'#1a1a1a', accent:'#ff5a4a' },
  { ar:'عصير القصب',       en:'SUGAR CANE JUICE', bg:'#1f4a1a', accent:'#9ee36b' },
  { ar:'مخبز العيش البلدي',en:'BALADI BAKERY',   bg:'#5b3a16', accent:'#f0d08a' },
  { ar:'بقالة الأمانة',    en:'EL AMANA GROCERY',bg:'#123a3a', accent:'#6fe0d0' },
  { ar:'موبايلات الصفا',   en:'ELSAFA MOBILES',  bg:'#101a3a', accent:'#7aa8ff' },
  { ar:'ورشة نجارة الأسطة',en:'NAGGAR WORKSHOP', bg:'#3a2a14', accent:'#d9b478' },
  { ar:'كوافير النجوم',    en:'NOGOUM BARBER',   bg:'#2b1436', accent:'#ff9ae0' },
  { ar:'فول وطعمية',       en:'FOUL & TAMIYA',   bg:'#4a2c10', accent:'#ffc247' },
  { ar:'تكييفات النصر',    en:'EL NASR AC',      bg:'#0e2a45', accent:'#8fd3ff' },
  { ar:'حلواني التونسي',   en:'EL TOUNSY SWEETS',bg:'#4a1020', accent:'#ffd0a0' },
  { ar:'صيانة موبايلات',   en:'MOBILE REPAIR',   bg:'#1c2b1c', accent:'#a8e06a' },
  { ar:'مطعم البرنس',      en:'EL PRINCE',       bg:'#33200e', accent:'#ffcf7a' },
  { ar:'سوبر ماركت النيل', en:'NILE SUPERMARKET',bg:'#0d3350', accent:'#8fd3ff' }
];
const BILLBOARDS = [
  { ar:'كشري الزعيم', sub:'أشهر كشري في وسط البلد', bg:'#b3261e', tag:'التوصيل متاح' },
  { ar:'مياه نقية', sub:'برادة مياه في كل شارع', bg:'#0b5d8a', tag:'اتصل ١٩١٩١' },
  { ar:'اتعلم سواقة', sub:'مدرسة القاهرة للسواقة', bg:'#1f6b3a', tag:'خصم للمجموعات' },
  { ar:'صيانة تكييفات', sub:'تركيب وتمديد وشحن فريون', bg:'#2a3d8f', tag:'خدمة ٢٤ ساعة' },
  { ar:'عصير قصب طازة', sub:'كوباية على الطريق', bg:'#2f7a1f', tag:'٢ جنيه بس' },
  { ar:'مطعم وكبدة', sub:'فطار مصري أصلي', bg:'#8a3a12', tag:'من ٦ الصبح' }
];

// ---------- مواد ----------
const _matCache = new Map();
function mat(name, scene, tex, opt = {}) {
  // نفس الخامة = نفس الماتيريال، عشان الدمج حسب الماتيريال يشتغل فعلاً
  const key = name.replace(/\d+$/, '') + '|' + (tex ? tex.uniqueId : '') + '|' + JSON.stringify(opt);
  const hit = _matCache.get(key);
  if (hit && hit.getScene() === scene) return hit;
  const m = new PBRMaterial(name, scene);
  _matCache.set(key, m);
  m.albedoTexture = tex || null;
  m.metallic = opt.metallic ?? 0.02;
  m.roughness = opt.roughness ?? 0.85;
  m.environmentIntensity = opt.env ?? 0.9;
  if (opt.color) m.albedoColor = Color3.FromHexString(opt.color);
  if (opt.emissive) { m.emissiveColor = Color3.FromHexString(opt.emissive); m.emissiveIntensity = opt.emissiveIntensity ?? 1; }
  m.backFaceCulling = opt.cull ?? true;
  return m;
}

export function buildCity(scene, q, opts = {}) {
  const root = new TransformNode('city', scene);
  const staticMeshes = [];
  const signMats = [];
  const glowMeshes = [];
  const roads = [];       // أعمدة/حواجز للتصادم
  const shadowCasters = [];
  const add = (m) => { m.parent = root; staticMeshes.push(m); return m; };

  const asphalt = asphaltTex(scene, q.texSize >= 512 ? 512 : 256);
  asphalt.uScale = 3; asphalt.vScale = 22;
  const paving = concreteTex(scene, q.texSize >= 512 ? 512 : 256);
  paving.uScale = 1; paving.vScale = 1;
  const roadMat = mat('roadMat', scene, asphalt, { roughness: 0.92, metallic: 0.0 });
  // رصيف أسمنتي مطفي (من غير لمعان البيئة) عشان يبان مختلف عن الأسفلت
  const paveMat = mat('paveMat', scene, paving, { roughness: 1.0, metallic: 0.0, env: 0.22 });
  const groundTex = concreteTex(scene, 256);
  groundTex.uScale = 80; groundTex.vScale = 80;
  const groundMat = mat('groundMat', scene, groundTex, { roughness: 1.0, metallic: 0.0, env: 0.18 });
  const curbMat = mat('curbMat', scene, null, { color: '#c9c4b8', roughness: 0.8 });
  const lineMat = new StandardMaterial('lineMat', scene);
  lineMat.diffuseColor = new Color3(0.93, 0.93, 0.9); lineMat.emissiveColor = new Color3(0.22, 0.22, 0.2);
  lineMat.specularColor = new Color3(0, 0, 0);

  // ---------- أرضية عامة ----------
  const ground = add(MeshBuilder.CreateGround('ground', { width: AREA.x1 - AREA.x0 + 600, height: AREA.z1 - AREA.z0 + 600 }, scene));
  ground.position.set((AREA.x0 + AREA.x1) / 2, -0.35, (AREA.z0 + AREA.z1) / 2);
  ground.material = groundMat;
  ground.receiveShadows = true;
  ground.isPickable = false;

  // ---------- أسفلت الشوارع ----------
  const roadY = 0.01;
  for (const s of STREETS) {
    const len = s.to - s.from;
    const g = MeshBuilder.CreateGround('rd_' + s.id, s.axis === 'z' ? { width: s.w, height: len } : { width: len, height: s.w }, scene);
    g.position.set(s.axis === 'z' ? s.c : (s.from + s.to) / 2, roadY, s.axis === 'z' ? (s.from + s.to) / 2 : s.c);
    g.material = roadMat; g.receiveShadows = true; g.isPickable = false;
    add(g);
  }
  // ميدان التحرير: أرضية أسفلتية مفتوحة
  const sq = MeshBuilder.CreateGround('sq', { width: SQUARE.x1 - SQUARE.x0, height: SQUARE.z1 - SQUARE.z0 }, scene);
  sq.position.set(SQUARE.cx, roadY, SQUARE.cz); sq.material = roadMat; sq.receiveShadows = true; sq.isPickable = false;
  add(sq);

  // ---------- خطوط الطريق ----------
  const dashGeo = [];
  const addLine = (x, z, w, d, rot = 0) => {
    const p = MeshBuilder.CreatePlane('ln', { width: w, height: d }, scene);
    p.rotation.x = Math.PI / 2; p.rotation.y = rot;
    p.position.set(x, roadY + 0.035, z); p.material = lineMat; p.isPickable = false;
    add(p);
  };
  for (const s of STREETS) {
    if (s.axis === 'z') {
      for (let z = s.from + 4; z < s.to - 2; z += 8) { addLine(s.c, z + 2, 0.28, 4.2); }
      addLine(s.c - s.w / 2 + 0.7, (s.from + s.to) / 2, 0.18, s.to - s.from - 4);
      addLine(s.c + s.w / 2 - 0.7, (s.from + s.to) / 2, 0.18, s.to - s.from - 4);
    } else {
      for (let x = s.from + 4; x < s.to - 2; x += 8) { addLine(x + 2, s.c, 4.2, 0.28); }
      addLine((s.from + s.to) / 2, s.c - s.w / 2 + 0.7, s.to - s.from - 4, 0.18);
      addLine((s.from + s.to) / 2, s.c + s.w / 2 - 0.7, s.to - s.from - 4, 0.18);
    }
  }

  // ---------- الأرصفة (مربعات حول البلوكات) ----------
  const sidewalk = (x0, z0, x1, z1) => {
    const w = x1 - x0, d = z1 - z0;
    // بلاط بقياس ثابت (١.٣ م) على الوش العلوي مهما كان طول الرصيف
    const TILE = 1.3;
    const fu = [];
    for (let i = 0; i < 6; i++) fu.push(new Vector4(0, 0, 1, 1));
    fu[4] = new Vector4(0, 0, Math.max(1, w / TILE), Math.max(1, d / TILE));
    const b = MeshBuilder.CreateBox('sw', { width: w, height: 0.16, depth: d, faceUV: fu }, scene);
    b.position.set((x0 + x1) / 2, 0.08, (z0 + z1) / 2);
    b.material = paveMat; b.receiveShadows = true; b.isPickable = false;
    add(b);
  };
  // بلوكات وسط البلد
  const BLOCKS = [
    { x0:1, z0:-96, x1:87, z1:-20 },
    { x0:1, z0:-4,  x1:87, z1:76 },
    { x0:105, z0:-96, x1:200, z1:76 },
    { x0:-200, z0:-96, x1:-140, z1:110 }
  ];
  for (const b of BLOCKS) {
    sidewalk(b.x0 - 4, b.z0 - 4, b.x1 + 4, b.z0);       // شمال
    sidewalk(b.x0 - 4, b.z1, b.x1 + 4, b.z1 + 4);       // جنوب
    sidewalk(b.x0 - 4, b.z0, b.x0, b.z1);               // غرب
    sidewalk(b.x1, b.z0, b.x1 + 4, b.z1);               // شرق
  }
  // رصيف حول الميدان
  sidewalk(SQUARE.x0, SQUARE.z0 - 4, SQUARE.x1 + 4, SQUARE.z0);
  sidewalk(SQUARE.x0, SQUARE.z1, SQUARE.x1 + 4, SQUARE.z1 + 4);

  // ---------- جزيرة الميدان (حديقة + سارية علم) ----------
  const island = MeshBuilder.CreateCylinder('island', { height: 0.3, diameter: 1, tessellation: 48 }, scene);
  island.scaling.set(46, 1, 28);
  island.position.set(SQUARE.cx, 0.15, SQUARE.cz);
  // تكستشر مستقل للجزيرة: الوش الجانبي للأسطوانة بيلف حول المحيط فمحتاج تكرار مختلف
  const islandPave = kerbTex(scene, 256, 64);
  islandPave.uScale = 26; islandPave.vScale = 1;
  const islandMat = mat('islandMat', scene, islandPave, { roughness: 0.9 });
  // من غير ده الوش الرأسي بيطلع أسود تماماً (مفيش شمس مباشرة على الجنب)
  islandMat.emissiveTexture = islandPave;
  islandMat.emissiveColor = new Color3(0.38, 0.38, 0.35);
  island.material = islandMat; island.receiveShadows = true;
  add(island);
  const grass = MeshBuilder.CreateCylinder('grass', { height: 0.34, diameter: 1, tessellation: 48 }, scene);
  grass.scaling.set(42, 1, 25);
  grass.position.set(SQUARE.cx, 0.17, SQUARE.cz);
  const grassMat = mat('grassMat', scene, null, { color: '#56743a', roughness: 0.95 });
  grassMat.emissiveColor = new Color3(0.11, 0.15, 0.08);
  grass.material = grassMat; grass.receiveShadows = true;
  add(grass);
  // سارية العلم
  const pole = MeshBuilder.CreateCylinder('pole', { height: 22, diameter: 0.35, tessellation: 12 }, scene);
  pole.position.set(SQUARE.cx, 11, SQUARE.cz); pole.material = mat('poleMat', scene, null, { color: '#cfd4d8', metallic: 0.8, roughness: 0.3 });
  add(pole); shadowCasters.push(pole);
  const flag = MeshBuilder.CreatePlane('flag', { width: 5, height: 3.2 }, scene);
  flag.position.set(SQUARE.cx + 2.6, 19.4, SQUARE.cz); flag.rotation.y = Math.PI / 2;
  const flagMat = new StandardMaterial('flagMat', scene);
  const flagTex = egyptFlagTex(scene, 384, 256);
  // المستوى بيرندر الصورة مقلوبة رأسياً، فبنقلب الـV هنا عشان الأحمر يبقى فوق والعقاب في النص
  flagTex.vScale = -1; flagTex.vOffset = 1;
  flagMat.diffuseTexture = flagTex; flagMat.emissiveTexture = flagTex;
  flagMat.emissiveColor = new Color3(0.6, 0.6, 0.6); flagMat.diffuseColor = new Color3(1, 1, 1);
  flagMat.backFaceCulling = false; flagMat.twoSidedLighting = true; flag.material = flagMat;
  add(flag);

  // ---------- مباني البلوكات ----------
  let seed = 11;
  const facadeCache = new Map();
  const getFacade = (floors, bays, aspect) => {
    const ratio = Math.max(0.5, Math.min(2.0, aspect));
    // تنويع أقل = تكستشرات أقل = draw calls أقل، والفرق مش باين للعين
    const key = floors + 'x' + bays + 'x' + (Math.round(ratio * 4) / 4) + 'x' + (seed % 3);
    if (facadeCache.has(key)) return facadeCache.get(key);
    // الواجهات 1024 على high/خرافي بس؛ متوسط 512 وموبايل 256 عشان ذاكرة الموبايل
    const px = (q.key === 'high' || q.key === 'ultra') ? 1024 : (q.key === 'medium' ? 512 : 256);
    const t = facadeTex(scene, { seed: seed++, floors, bays, px, aspect: ratio });
    facadeCache.set(key, t);
    return t;
  };
  // كل لافتات المحلات على أطلس واحد: قبل كده كل اسم محل كان ليه تكستشر وماتيريال
  // لوحده = ~20 draw call في أي شارع فيه محلات. دلوقتي ماتيريال واحد والـUVs بتتحوّل
  // على خانة اللافتة في الأطلس، والدمج بيلمّهم في mesh واحد.
  const shopAtlas = shopSignAtlasTex(scene, SHOPS);
  const shopAtlasMat = new StandardMaterial('shmAtlas', scene);
  shopAtlasMat.diffuseTexture = shopAtlas.tex; shopAtlasMat.diffuseColor = new Color3(0, 0, 0);
  shopAtlasMat.emissiveTexture = shopAtlas.tex; shopAtlasMat.emissiveColor = new Color3(1, 1, 1);
  shopAtlasMat.specularColor = new Color3(0, 0, 0);
  // اللافتة من ضهرها بتتعرض معكوسة، فأي حد يشوفها من ورا كان بيقرا نص مقلوب.
  // قفل الوش الخلفي: الشارع بيشوف الوش الأمامي بس، ومن ورا مش بتترسم خالص.
  shopAtlasMat.backFaceCulling = true;
  signMats.push(shopAtlasMat);
  const mapSignUV = (mesh, ar) => {
    const r = shopAtlas.uv.get(ar); if (!r) return;
    const uvs = mesh.getVerticesData(VertexBuffer.UVKind);
    if (!uvs) return;
    for (let i = 0; i < uvs.length; i += 2) {
      uvs[i] = r.u0 + uvs[i] * (r.u1 - r.u0);
      uvs[i + 1] = r.v0 + uvs[i + 1] * (r.v1 - r.v0);
    }
    mesh.setVerticesData(VertexBuffer.UVKind, uvs, false, 2);
  };

  const building = (cx, cz, w, d, floors, facing) => {
    const h = 3.3 * floors + 1.2;
    const bays = Math.max(2, Math.round(w / 4.2));
    const fac = getFacade(floors, bays, w / h);
    const bmat = mat('bmat', scene, fac, { roughness: 0.88 });
    fac.uScale = 1; fac.vScale = 1;
    const b = MeshBuilder.CreateBox('bld', { width: w, height: h, depth: d }, scene);
    b.position.set(cx, h / 2, cz);
    b.material = bmat; b.receiveShadows = true; b.isPickable = false;
    add(b); shadowCasters.push(b);
    // كورنيش السطح
    const corn = MeshBuilder.CreateBox('corn', { width: w + 0.5, height: 0.45, depth: d + 0.5 }, scene);
    corn.position.set(cx, h - 0.2, cz); corn.material = mat('cornMat', scene, null, { color: '#e8e0cf', roughness: 0.85 });
    add(corn);
    // خزانات مياه + أطباق
    const tanks = 1 + (Math.abs(Math.round(cx + cz)) % 2);
    for (let i = 0; i < tanks; i++) {
      const t = MeshBuilder.CreateCylinder('tank', { height: 1.5, diameter: 1.5, tessellation: 10 }, scene);
      t.position.set(cx + (i - 0.5) * w * 0.3, h + 0.75, cz + (i % 2 ? 1.4 : -1.4));
      t.material = mat('tankMat', scene, null, { color: '#9aa3a8', roughness: 0.7 });
      add(t);
    }
    const dish = MeshBuilder.CreateSphere('dish', { diameter: 1.1, segments: 8 }, scene);
    dish.position.set(cx - w * 0.25, h + 0.9, cz + d * 0.2);
    dish.material = mat('dishMat', scene, null, { color: '#d8d8d0', roughness: 0.6 });
    add(dish);

    // محلات الدور الأرضي على الواجهة
    const faceZ = facing === 's' ? cz + d / 2 + 0.06 : cz - d / 2 - 0.06;
    const faceX = facing === 'e' ? cx + w / 2 + 0.06 : cx - w / 2 - 0.06;
    const isZ = facing === 's' || facing === 'n';
    const spanLen = isZ ? w : d;
    const nShops = Math.max(1, Math.floor(spanLen / 12));
    for (let i = 0; i < nShops; i++) {
      const shop = SHOPS[(Math.abs(Math.round(cx * 7 + cz * 3)) + i * 5) % SHOPS.length];
      const sw = spanLen / nShops - 0.5;
      const smat = shopAtlasMat;
      const sgn = MeshBuilder.CreatePlane('shop', { width: Math.min(sw, 4.8), height: 1.55 }, scene);
      mapSignUV(sgn, shop.ar);
      const off = -spanLen / 2 + (i + 0.5) * (spanLen / nShops);
      if (isZ) { sgn.position.set(cx + off, 3.25, faceZ + (facing === 's' ? 0.22 : -0.22)); sgn.rotation.y = facing === 's' ? Math.PI : 0; }
      else { sgn.position.set(faceX + (facing === 'e' ? 0.22 : -0.22), 3.25, cz + off); sgn.rotation.y = facing === 'e' ? -Math.PI / 2 : Math.PI / 2; }
      sgn.material = smat; sgn.isPickable = false;
      add(sgn);
      signMats.push(smat);
      // مظلة بميل وعمودين
      const awm = mat('awnm', scene, null, { color: i % 2 ? '#b23b32' : '#2f6b46', roughness: 0.85 });
      const awW = Math.min(sw * 0.92, 4.4);
      const aw = MeshBuilder.CreateBox('awn', { width: awW, height: 0.06, depth: 1.35 }, scene);
      // الاتجاه اللي المظلة بتطلع فيه: لازم يطابق جهة الواجهة بالظبط.
      // قبل كده الواجهة الشمالية كانت بتاخد اتجاه الغرب فالمظلة تطلع في الشارع بالعرض.
      const dirx = facing === 'e' ? 1 : (facing === 'w' ? -1 : 0);
      const dirz = facing === 's' ? 1 : (facing === 'n' ? -1 : 0);
      aw.position.set(sgn.position.x + dirx * 0.62, 2.62, sgn.position.z + dirz * 0.62);
      aw.rotation.y = sgn.rotation.y;
      aw.rotation.x = dirz !== 0 ? dirz * 0.16 : 0;
      aw.rotation.z = dirx !== 0 ? -dirx * 0.16 : 0;
      aw.material = awm; aw.isPickable = false; add(aw);
      const postMat = mat('awnPost', scene, null, { color: '#6b6f73', metallic: 0.5, roughness: 0.5 });
      for (const sgn2 of [-1, 1]) {
        const post = MeshBuilder.CreateCylinder('awnPost', { height: 2.45, diameter: 0.07, tessellation: 6 }, scene);
        const ox = dirz !== 0 ? sgn2 * awW * 0.44 : dirx * 1.18;
        const oz = dirz !== 0 ? dirz * 1.18 : sgn2 * awW * 0.44;
        post.position.set(sgn.position.x + ox, 1.24, sgn.position.z + oz);
        post.material = postMat; post.isPickable = false; add(post);
      }
    }
  };

  // توزيع مباني على البلوكات
  const fillBlock = (b, floorsMin, floorsMax, facingList) => {
    const w = b.x1 - b.x0, d = b.z1 - b.z0;
    const cols = Math.max(1, Math.round(w / 18));
    const rows = Math.max(1, Math.round(d / 20));
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const bw = w / cols - 0.6, bd = d / rows - 0.6;
        const cx = b.x0 + (i + 0.5) * (w / cols);
        const cz = b.z0 + (j + 0.5) * (d / rows);
        const floors = floorsMin + Math.floor(Math.random() * (floorsMax - floorsMin + 1));
        const facing = facingList[(i + j) % facingList.length];
        building(cx, cz, bw, bd, floors, facing);
      }
    }
  };
  // ---------- واجهات المحلات على كل حدود البلوكات (لافتات + مظلات + واجهات زجاج) ----------
  const glassFrontMat = new StandardMaterial('glassFront', scene);
  glassFrontMat.diffuseColor = new Color3(0.09, 0.12, 0.14);
  glassFrontMat.emissiveColor = new Color3(0.05, 0.06, 0.07);
  glassFrontMat.specularColor = new Color3(0.35, 0.35, 0.35);
  let shopIdx = 0;
  const addShopStrip = (xa, za, xb, zb, nx, nz) => {
    const dx = xb - xa, dz = zb - za;
    const len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.floor(len / 7.2));
    const rotY = Math.atan2(nx, nz);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const px = xa + dx * t + nx * 0.08, pz = za + dz * t + nz * 0.08;
      const shop = SHOPS[(shopIdx++) % SHOPS.length];
      const segLen = len / n - 0.6;
      // واجهة زجاج الدور الأرضي
      const gf = MeshBuilder.CreatePlane('gf', { width: segLen, height: 2.6 }, scene);
      gf.position.set(px, 1.5, pz); gf.rotation.y = rotY; gf.material = glassFrontMat; gf.isPickable = false;
      add(gf);
      // لافتة المحل
      const sm = shopAtlasMat;
      const sgn = MeshBuilder.CreatePlane('shop2', { width: Math.min(segLen, 4.8), height: 1.55 }, scene);
      mapSignUV(sgn, shop.ar);
      sgn.position.set(px + nx * 0.24, 3.3, pz + nz * 0.24); sgn.rotation.y = rotY + Math.PI;
      sgn.material = sm; sgn.isPickable = false; add(sgn); signMats.push(sm);
      // مظلة بميل وعمودين
      const awW2 = Math.min(segLen * 0.94, 4.4);
      const aw = MeshBuilder.CreateBox('awn2', { width: awW2, height: 0.06, depth: 1.3 }, scene);
      aw.position.set(px + nx * 0.62, 2.66, pz + nz * 0.62); aw.rotation.y = rotY;
      aw.rotation.x = nz !== 0 ? nz * 0.16 : 0;
      aw.rotation.z = nx !== 0 ? -nx * 0.16 : 0;
      aw.material = mat('awnm2' + (shopIdx % 3), scene, null, { color: ['#b23b32', '#2f6b46', '#2b4a7a'][shopIdx % 3], roughness: 0.85 });
      aw.isPickable = false; add(aw);
      const postMat2 = mat('awnPost2', scene, null, { color: '#6b6f73', metallic: 0.5, roughness: 0.5 });
      for (const sgn2 of [-1, 1]) {
        const post = MeshBuilder.CreateCylinder('awnPost2', { height: 2.45, diameter: 0.07, tessellation: 6 }, scene);
        const tx = -nz, tz = nx; // اتجاه موازي للواجهة
        post.position.set(px + nx * 1.18 + tx * sgn2 * awW2 * 0.44, 1.24, pz + nz * 1.18 + tz * sgn2 * awW2 * 0.44);
        post.material = postMat2; post.isPickable = false; add(post);
      }
      // مكيف فوق اللافتة
      if (i % 2 === 0) {
        const ac = MeshBuilder.CreateBox('ac2', { width: 0.9, height: 0.6, depth: 0.45 }, scene);
        ac.position.set(px + nx * 0.3, 4.4, pz + nz * 0.3); ac.rotation.y = rotY;
        ac.material = mat('acm', scene, null, { color: '#cfd2d0', roughness: 0.7 }); add(ac);
      }
    }
  };
  for (const b of BLOCKS) {
    addShopStrip(b.x0, b.z0, b.x1, b.z0, 0, -1);   // شمال البلوك
    addShopStrip(b.x0, b.z1, b.x1, b.z1, 0, 1);    // جنوب البلوك
    addShopStrip(b.x0, b.z0, b.x0, b.z1, -1, 0);   // غرب البلوك
    addShopStrip(b.x1, b.z0, b.x1, b.z1, 1, 0);    // شرق البلوك
  }

  fillBlock(BLOCKS[0], 4, 7, ['s', 'n', 'w', 'e']);
  fillBlock(BLOCKS[1], 4, 6, ['n', 's', 'w', 'e']);
  fillBlock(BLOCKS[2], 3, 6, ['w', 'n']);
  fillBlock(BLOCKS[3], 3, 5, ['e', 's']);

  // ---------- المتحف المصري (شمال الميدان) ----------
  const museum = new TransformNode('museum', scene);
  const musW = 108, musD = 58, musH = 17;
  const musMat = mat('musMat', scene, museumTex(scene, q.texSize >= 512 ? 1024 : 512), { color: '#e8cbb4', roughness: 0.85 });
  const musBody = MeshBuilder.CreateBox('musBody', { width: musW, height: musH, depth: musD }, scene);
  musBody.position.set(SQUARE.cx, musH / 2, SQUARE.z0 - 32);
  musBody.material = musMat; musBody.receiveShadows = true; musBody.parent = museum;
  add(musBody); shadowCasters.push(musBody);
  // بوابة + أعمدة
  const portico = MeshBuilder.CreateBox('portico', { width: 30, height: 12, depth: 5 }, scene);
  portico.position.set(SQUARE.cx, 6, SQUARE.z0 - 3); portico.material = musMat; portico.parent = museum;
  add(portico); shadowCasters.push(portico);
  for (let i = 0; i < 6; i++) {
    const col = MeshBuilder.CreateCylinder('col', { height: 11, diameter: 1.5, tessellation: 14 }, scene);
    col.position.set(SQUARE.cx - 12.5 + i * 5, 5.5, SQUARE.z0 - 0.4);
    col.material = mat('colMat', scene, null, { color: '#dcc6b0', roughness: 0.8 });
    col.parent = museum; add(col); shadowCasters.push(col);
  }
  const frieze = MeshBuilder.CreateBox('frieze', { width: musW + 1, height: 2.2, depth: musD + 1 }, scene);
  frieze.position.set(SQUARE.cx, musH + 0.6, SQUARE.z0 - 32); frieze.material = mat('frzMat', scene, null, { color: '#b8795c', roughness: 0.85 });
  add(frieze);
  const musSign = MeshBuilder.CreatePlane('musSign', { width: 20, height: 2.6 }, scene);
  musSign.position.set(SQUARE.cx, 13.4, SQUARE.z0 - 0.3);
  const musSignMat = new StandardMaterial('msm', scene);
  const mt = shopSignTex(scene, { ar:'المتحف المصري', en:'THE EGYPTIAN MUSEUM', bg:'#2a2118', fg:'#f0e0c0', accent:'#c9a227', flip: true });
  mt.anisotropicFilteringLevel = 8;
  musSignMat.diffuseTexture = mt; musSignMat.diffuseColor = new Color3(0, 0, 0);
  musSignMat.emissiveTexture = mt; musSignMat.emissiveColor = new Color3(1, 1, 1);
  musSign.material = musSignMat; add(musSign); signMats.push(musSignMat);

  // ---------- مجمع التحرير (جنوب الميدان) ----------
  const mogW = 104, mogD = 40, mogH = 30;
  const mog = MeshBuilder.CreateBox('mogamma', { width: mogW, height: mogH, depth: mogD }, scene);
  mog.position.set(SQUARE.cx, mogH / 2, SQUARE.z1 + 24);
  const mogFac = facadeTex(scene, { seed: 77, floors: 9, bays: 10, px: q.texSize >= 512 ? 512 : 256, shopRow: false });
  mog.material = mat('mogMat', scene, mogFac, { color: '#cfd0c8', roughness: 0.9 });
  mog.receiveShadows = true; add(mog); shadowCasters.push(mog);
  const mogSign = MeshBuilder.CreatePlane('mogSign', { width: 22, height: 2.4 }, scene);
  mogSign.position.set(SQUARE.cx, 12, SQUARE.z1 + 3.9); mogSign.rotation.y = Math.PI;
  const mogSignMat = new StandardMaterial('mgsm', scene);
  const mgt = shopSignTex(scene, { ar:'مجمع التحرير', en:'THE MOGAMMA', bg:'#243b26', fg:'#ffffff', accent:'#c9a227', flip: true });
  mgt.anisotropicFilteringLevel = 8;
  mogSignMat.diffuseTexture = mgt; mogSignMat.diffuseColor = new Color3(0, 0, 0);
  mogSignMat.emissiveTexture = mgt; mogSignMat.emissiveColor = new Color3(1, 1, 1);
  mogSign.material = mogSignMat; add(mogSign); signMats.push(mogSignMat);

  // ---------- لوحات أسماء الشوارع ----------
  const plateMatCache = new Map();
  const plateMat = (s) => {
    if (plateMatCache.has(s.id)) return plateMatCache.get(s.id);
    const t = streetPlateTex(scene, s.ar, s.en);
    const m = new StandardMaterial('plm_' + s.id, scene);
    m.diffuseTexture = t; m.emissiveTexture = t; m.emissiveColor = new Color3(0.75, 0.75, 0.75);
    m.specularColor = new Color3(0.1, 0.1, 0.1);
    plateMatCache.set(s.id, m);
    return m;
  };
  const addPlate = (s, x, z, rotY) => {
    const pole = MeshBuilder.CreateCylinder('plpole', { height: 3.4, diameter: 0.12, tessellation: 8 }, scene);
    pole.position.set(x, 1.7, z); pole.material = mat('ppm', scene, null, { color: '#8d949a', metallic: 0.6, roughness: 0.45 });
    add(pole);
    const p = MeshBuilder.CreatePlane('plate', { width: 3.2, height: 1.0 }, scene);
    p.position.set(x, 3.5, z); p.rotation.y = rotY; p.material = plateMat(s);
    p.isPickable = false; add(p);
  };
  // لوحات على تقاطعات الشوارع الرئيسية
  addPlate(STREETS[0], -8 + 11.5, -12 - 11, Math.PI * 0.75);
  addPlate(STREETS[0], -8 - 11.5, -104 + 11, -Math.PI * 0.25);
  addPlate(STREETS[1], 96 + 11.5, -12 + 11, -Math.PI * 0.25);
  addPlate(STREETS[1], 96 - 11.5, -104 - 11, Math.PI * 0.75);
  addPlate(STREETS[2], 40, -104 + 10.5, Math.PI);
  addPlate(STREETS[2], 70, -104 + 10.5, Math.PI);
  addPlate(STREETS[3], 40, -12 - 10.5, 0);
  addPlate(STREETS[3], 70, -12 - 10.5, 0);
  addPlate(STREETS[4], 40, 84 - 10.5, 0);
  addPlate(SQUARE_PLATE(), SQUARE.cx, SQUARE.z1 - 6, 0);

  function SQUARE_PLATE() { return { id:'tahrirSq', ar:'ميدان التحرير', en:'TAHRIR SQUARE' }; }

  // ---------- لوحات إعلانات على واجهات ----------
  const bbMatCache = [];
  const addBillboard = (x, y, z, w, h, rotY, cfg) => {
    const t = billboardTex(scene, cfg);
    const m = new StandardMaterial('bbm' + bbMatCache.length, scene);
    m.diffuseTexture = t; m.emissiveTexture = t; m.emissiveColor = new Color3(0.55, 0.55, 0.55);
    m.specularColor = new Color3(0.05, 0.05, 0.05);
    bbMatCache.push(m);
    const p = MeshBuilder.CreatePlane('bb', { width: w, height: h }, scene);
    p.position.set(x, y, z); p.rotation.y = rotY; p.material = m; p.isPickable = false;
    add(p); signMats.push(m);
  };
  addBillboard(44, 12.5, -96.3, 16, 8, Math.PI, BILLBOARDS[0]);
  addBillboard(44, 9.5, -19.7, 14, 7, 0, BILLBOARDS[1]);
  addBillboard(0.6, 11, 30, 12, 6, -Math.PI / 2, BILLBOARDS[2]);
  addBillboard(88.4, 10, 30, 12, 6, Math.PI / 2, BILLBOARDS[3]);
  addBillboard(-18.4, 9, 0, 12, 6, Math.PI / 2, BILLBOARDS[4]);
  addBillboard(44, 13.5, 76.4, 15, 7.5, 0, BILLBOARDS[5]);

  // ---------- أعمدة نور + إشارات + أشجار + أكشاك ----------
  const lampMat = mat('lampMat', scene, null, { color: '#5a6166', metallic: 0.7, roughness: 0.4 });
  const bulbMat = new StandardMaterial('bulbMat', scene);
  bulbMat.diffuseColor = new Color3(0.9, 0.85, 0.7); bulbMat.emissiveColor = new Color3(1.0, 0.85, 0.5);
  const lamps = [];
  const addLamp = (x, z, rotY = 0) => {
    const post = MeshBuilder.CreateCylinder('lpost', { height: 7.5, diameter: 0.18, tessellation: 8 }, scene);
    post.position.set(x, 3.75, z); post.material = lampMat; add(post); shadowCasters.push(post);
    const arm = MeshBuilder.CreateBox('larm', { width: 0.14, height: 0.14, depth: 2.0 }, scene);
    arm.position.set(x, 7.4, z); arm.rotation.y = rotY; arm.material = lampMat; add(arm);
    const head = MeshBuilder.CreateBox('lhead', { width: 0.5, height: 0.22, depth: 1.0 }, scene);
    head.position.set(x + Math.sin(rotY) * 1.0, 7.25, z + Math.cos(rotY) * 1.0);
    head.rotation.y = rotY; head.material = bulbMat; add(head); lamps.push(head);
  };
  for (const s of STREETS) {
    if (s.axis === 'z') {
      for (let z = s.from + 12; z < s.to - 6; z += 26) {
        addLamp(s.c - s.w / 2 - 2.2, z, Math.PI / 2);
        addLamp(s.c + s.w / 2 + 2.2, z + 13, -Math.PI / 2);
      }
    } else {
      for (let x = s.from + 12; x < s.to - 6; x += 26) {
        addLamp(x, s.c - s.w / 2 - 2.2, 0);
        addLamp(x + 13, s.c + s.w / 2 + 2.2, Math.PI);
      }
    }
  }

  // إشارات مرور
  const signalPole = mat('sigMat', scene, null, { color: '#2f3438', metallic: 0.5, roughness: 0.5 });
  const addSignal = (x, z, rotY) => {
    const post = MeshBuilder.CreateCylinder('sipost', { height: 4.2, diameter: 0.16, tessellation: 8 }, scene);
    post.position.set(x, 2.1, z); post.material = signalPole; add(post);
    const box = MeshBuilder.CreateBox('sibox', { width: 0.5, height: 1.3, depth: 0.35 }, scene);
    box.position.set(x, 4.4, z); box.rotation.y = rotY; box.material = signalPole; add(box);
    const cols = ['#ff3b30', '#ffcc00', '#34c759'];
    cols.forEach((c, i) => {
      const l = MeshBuilder.CreateSphere('sil', { diameter: 0.28, segments: 8 }, scene);
      l.position.set(x + Math.sin(rotY) * 0.2, 4.85 - i * 0.42, z + Math.cos(rotY) * 0.2);
      const m = new StandardMaterial('silm' + i + x, scene);
      m.emissiveColor = Color3.FromHexString(c); m.diffuseColor = Color3.FromHexString(c);
      l.material = m; add(l);
      if (i === 2) { glowMeshes.push(l); }
    });
  };
  addSignal(-20.5, -20.5, Math.PI * 0.25);
  addSignal(84.5, -20.5, -Math.PI * 0.25);
  addSignal(-20.5, -96.5, Math.PI * 0.75);
  addSignal(84.5, -96.5, -Math.PI * 0.75);

  // نخيل + شجر
  const trunkMat = mat('trunkMat', scene, null, { color: '#7a5c3e', roughness: 0.95 });
  const leafMat = mat('leafMat', scene, null, { color: '#3f6b2f', roughness: 0.9 });
  const addPalm = (x, z, h = 7) => {
    const tr = MeshBuilder.CreateCylinder('trunk', { height: h, diameterTop: 0.28, diameterBottom: 0.5, tessellation: 8 }, scene);
    tr.position.set(x, h / 2, z); tr.material = trunkMat; add(tr); shadowCasters.push(tr);
    for (let i = 0; i < 7; i++) {
      const leaf = MeshBuilder.CreateBox('leaf', { width: 0.42, height: 0.06, depth: 3.0 }, scene);
      const a = (i / 7) * Math.PI * 2;
      leaf.position.set(x + Math.cos(a) * 1.35, h + 0.05, z + Math.sin(a) * 1.35);
      leaf.rotation.y = -a + Math.PI / 2; leaf.rotation.z = 0.30;
      leaf.material = leafMat; add(leaf);
    }
  };
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addPalm(SQUARE.cx + Math.cos(a) * 30, SQUARE.cz + Math.sin(a) * 18, 6.5 + (i % 3));
  }
  for (let z = -90; z < 160; z += 34) { addPalm(-8 - 12, z, 6 + (z % 2)); addPalm(96 + 12, z + 16, 6); }

  // أكشاك
  const kioskMat = mat('kioskMat', scene, kioskTex(scene, 256), { color: '#ffffff', roughness: 0.7 });
  const addKiosk = (x, z, rotY) => {
    const k = MeshBuilder.CreateBox('kiosk', { width: 2.6, height: 2.5, depth: 1.8 }, scene);
    k.position.set(x, 1.25, z); k.rotation.y = rotY; k.material = kioskMat; add(k); shadowCasters.push(k);
    const roof = MeshBuilder.CreateBox('kroof', { width: 3.0, height: 0.16, depth: 2.2 }, scene);
    roof.position.set(x, 2.6, z); roof.rotation.y = rotY; roof.material = mat('kroofm', scene, null, { color: '#c0392b', roughness: 0.8 });
    add(roof);
  };
  addKiosk(-8 - 11.5, 40, 0.2);
  addKiosk(96 + 11.5, -40, -0.3);
  addKiosk(40, -12 - 10.5, 0);

  // ---------- دمج الهندسة الساكنة لتقليل draw calls ----------
  // دمج كامل على high/خرافي (أقل draws). على الموبايل/المتوسط بنقسم المدينة
  // خلايا مكانية: الدمج الكامل بيمنع الـfrustum culling فالمثلثات بتتضاعف
  const cell = q.key === 'mobile' ? 100 : 0;
  const keepOut = new Set(glowMeshes);
  // ماتيريالات متطابقة الشكل (نفس التكستشر والألوان) بتتشارك ماتيريال واحد،
  // عشان الدمج يلمها في mesh واحد بدل draw لكل واحدة
  const signSet = new Set(signMats);
  const sigOf = (mt) => {
    const t = mt.albedoTexture || mt.diffuseTexture || null;
    const c = mt.albedoColor || mt.diffuseColor || null;
    const e = mt.emissiveColor || null;
    return [t ? t.uniqueId : '-', c ? c.toHexString() : '-', e ? e.toHexString() : '-',
      mt.metallic ?? '-', mt.roughness ?? '-', mt.alpha ?? 1, mt.backFaceCulling ? 1 : 0,
      mt.emissiveTexture ? mt.emissiveTexture.uniqueId : '-'].join('|');
  };
  const canon = new Map();
  for (const m of staticMeshes) {
    const mt = m.material;
    if (!mt || keepOut.has(m) || signSet.has(mt) || m.isDisposed()) continue;
    const sg = sigOf(mt);
    const hit = canon.get(sg);
    if (!hit) canon.set(sg, mt);
    else if (hit !== mt && hit.getScene() === mt.getScene()) m.material = hit;
  }
  const groups = new Map();
  for (const m of staticMeshes) {
    if (!m.material || keepOut.has(m) || m.isDisposed()) continue;
    let k = m.material.uniqueId;
    if (cell) {
      // كل العناصر مضافة على root في الأصل، فـposition هي الإحداثي العالمي
      k += '|' + Math.floor(m.position.x / cell) + ',' + Math.floor(m.position.z / cell);
    }
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(m);
  }
  const merged = [];
  for (const [, list] of groups) {
    if (list.length < 2) { merged.push(list[0]); continue; }
    try {
      const mm = Mesh.MergeMeshes(list, true, true, undefined, false, false);
      if (mm) { mm.parent = root; mm.isPickable = false; mm.receiveShadows = true; mm.freezeWorldMatrix(); merged.push(mm); }
      else merged.push(...list);
    } catch (e) { merged.push(...list); }
  }
  for (const m of merged) m.receiveShadows = true;
  // رؤوس أعمدة النور بتتدمج هي كمان (كانت 23 draw) وبعدين بتتحط في الـglow
  for (const m of merged) if (m.material === bulbMat) glowMeshes.push(m);
  // الظلال من الكتل الكبيرة بس: العناصر الصغيرة كانت بتضيف draws في خرائط الظل
  // من غير فرق مرئي
  const casters = merged.filter((m) => {
    const bb = m.getBoundingInfo().boundingBox;
    const ex = bb.extendSizeWorld || bb.extendSize;
    return Math.max(ex.x, ex.z) >= 8 && ex.y >= 4;
  });
  return { root, staticMeshes: merged, signMats, glowMeshes, shadowCasters: casters, grassMat, groundMat, paveMat, roadMat, lamps, BLOCKS, sidewalk };
}
