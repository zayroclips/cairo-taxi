// buildDistrict — تجميع منطقة صغيرة متقنة: تقاطع شارعين مصريين بمقياس حقيقي.
// الواجهة: buildDistrict(scene, opts) => { root, kit, stats, update(camera), dispose() }
// مفيش أي اعتماد على محرك اللعبة — يتركب على أي مشهد Babylon.

import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StreetKit, SCALE } from './kit.js';
import { asphaltTexture, pbr } from './textures.js';
import { STREETS } from './names.js';

const street = (ar) => STREETS.find(s => s.ar === ar) || STREETS[0];

export function buildDistrict(scene, opts = {}) {
  const {
    quality = 'high',        // high | medium | low
    seed = 2024,
    streetA = 'شارع طلعت حرب',   // الشارع الرئيسي (شمال-جنوب)
    streetB = 'شارع شريف',       // الشارع المتقاطع (شرق-غرب)
    cars = 4,
    trees = 6,
  } = opts;

  const kit = new StreetKit(scene, { quality, seed });
  kit._center = { x: 0, z: 0 };
  const root = kit.root;
  const A = street(streetA), B = street(streetB);

  const nsW = SCALE.roadMain;      // ١٦ م
  const ewW = SCALE.roadSide;      // ١٢ م
  const walk = SCALE.sidewalk;     // ٢.٥ م
  const nsHalf = nsW / 2, ewHalf = ewW / 2;
  const frontNS = nsHalf + walk;   // ١٠.٥ م — خط واجهات الشارع الرئيسي
  const frontEW = ewHalf + walk;   // ٨.٥ م — خط واجهات الشارع المتقاطع

  // أرضية أسفلت عامة
  const ground = MeshBuilder.CreateGround('district-ground', { width: 320, height: 320, subdivisions: 4 }, scene);
  const groundTex = asphaltTexture(scene, { seed: 7, size: 1024 });
  groundTex.uScale = 64; groundTex.vScale = 64;
  const groundMat = pbr(scene, 'm-ground', { albedo: groundTex, rough: 0.96 });
  ground.material = groundMat;
  ground.position.y = -0.02;
  ground.receiveShadows = true;
  ground.parent = root;

  // الأرصفة (٤ قطع للشارع الرئيسي + ٤ للمتقاطع، مفتوحة عند التقاطع)
  const segLen = 92;
  for (const sz of [-1, 1]) {
    for (const side of [-1, 1]) {
      kit.sidewalk({ axis: 'z', length: segLen, center: [0, sz * (ewHalf + segLen / 2 + 2)], side, roadWidth: nsW });
      kit.sidewalk({ axis: 'x', length: segLen, center: [sz * (nsHalf + segLen / 2 + 2), 0], side, roadWidth: ewW });
    }
  }

  // علامات الطريق
  kit.markings({ axis: 'z', length: 200, center: [0, 0], width: nsW, lanes: 4, crossing: false });
  kit.markings({ axis: 'x', length: 200, center: [0, 0], width: ewW, lanes: 4, crossing: false });
  // خطوط عبور المشاة عند التقاطع
  const paint = kit.pool('paint', 'box', kit.materials.paint, 0);
  for (const s of [-1, 1]) {
    for (let i = -nsHalf + 0.8; i < nsHalf - 0.4; i += 1.15) {
      kit.add(paint, { pos: [i, 0.012, s * (ewHalf + 2.2)], scale: [0.55, 0.004, 3.2] });
    }
    for (let i = -ewHalf + 0.8; i < ewHalf - 0.4; i += 1.15) {
      kit.add(paint, { pos: [s * (nsHalf + 2.2), 0.012, i], scale: [3.2, 0.004, 0.55] });
    }
  }
  // خط وقوف قبل التقاطع
  for (const s of [-1, 1]) {
    kit.add(paint, { pos: [0, 0.012, s * (ewHalf + 4.4)], scale: [nsW - 0.6, 0.004, 0.35] });
    kit.add(paint, { pos: [s * (nsHalf + 4.4), 0.012, 0], scale: [0.35, 0.004, ewW - 0.6] });
  }

  // ---------- المباني ----------
  const buildings = [];
  const rnd = (() => { let a = seed >>> 0; return () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296); })();
  const pickInt = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const corner = { sx, sz };
      // مبنى الركن: بيواجه الشارع المتقاطع (شرق-غرب)
      const wB = pickInt(16, 20), dB = pickInt(13, 16), fB = pickInt(5, 7);
      // المبنى ده وشه على الشارع المتقاطع: عرضه على محور x وعمقه على محور z
      buildings.push(kit.building({
        pos: [sx * (frontNS + wB / 2), sz * (frontEW + dB / 2)],
        face: sz < 0 ? 'south' : 'north',
        width: wB, depth: dB, floors: fB,
        seed: seed + sx * 7 + sz * 13,
        shops: wB > 18 ? 2 : 2,
        plaster: Math.abs(sx + sz) % 3,
        plate: { ar: B.ar, en: B.en, zone: B.zone },
        houseNumber: pickInt(2, 46),
      }));
      // مبنيين على الشارع الرئيسي بعد مبنى الركن
      let zCursor = frontEW + wB;
      for (let k = 0; k < 3; k++) {
        const wA = pickInt(13, 18), dA = pickInt(13, 16), fA = pickInt(4, 7);
        buildings.push(kit.building({
          pos: [sx * (frontNS + dA / 2), sz * (zCursor + wA / 2)],
          face: sx < 0 ? 'east' : 'west',
          width: wA, depth: dA, floors: fA,
          seed: seed + 100 + k * 31 + sx * 7 + sz * 13,
          shops: 2,
          plaster: (k + 1) % 3,
          plate: k === 0 ? { ar: A.ar, en: A.en, zone: A.zone } : null,
          houseNumber: pickInt(48, 90),
        }));
        zCursor += wA;
      }
      // مبنى إضافي على المتقاطع بعد مبنى الركن (بس على ناحية واحدة عشان مايبقاش مكرر)
      if (sz > 0) {
        const wC = pickInt(14, 18), dC = pickInt(13, 15), fC = pickInt(4, 6);
        buildings.push(kit.building({
          pos: [sx * (frontNS + wB + wC / 2), sz * (frontEW + dC / 2)],
          face: sz < 0 ? 'south' : 'north',
          width: wC, depth: dC, floors: fC,
          seed: seed + 300 + sx * 11 + sz * 5,
          shops: 2, plaster: 2,
          houseNumber: pickInt(1, 40),
        }));
      }
    }
  }

  // ---------- لوحات أسماء الشوارع على أعمدة عند التقاطع ----------
  const plateSpots = [
    { pos: [-(nsHalf + 1.4), (ewHalf + 1.4)], rotY: 0, st: A },
    { pos: [(nsHalf + 1.4), (ewHalf + 1.4)], rotY: -Math.PI / 2, st: B },
    { pos: [(nsHalf + 1.4), -(ewHalf + 1.4)], rotY: Math.PI, st: A },
    { pos: [-(nsHalf + 1.4), -(ewHalf + 1.4)], rotY: Math.PI / 2, st: B },
  ];
  for (const p of plateSpots) kit.streetPlate({ pos: p.pos, rotY: p.rotY, ar: p.st.ar, en: p.st.en, zone: p.st.zone });

  // ---------- عناصر الشارع ----------
  for (let i = 0; i < 4; i++) {
    const z = 18 + i * 40;
    kit.lamp({ pos: [-(nsHalf + 1.0), z], rotY: -Math.PI / 2 });
    kit.lamp({ pos: [(nsHalf + 1.0), -z], rotY: Math.PI / 2 });
  }
  for (let i = 0; i < 3; i++) {
    const x = 24 + i * 40;
    kit.lamp({ pos: [x, -(ewHalf + 1.0)], rotY: 0 });
    kit.lamp({ pos: [-x, (ewHalf + 1.0)], rotY: Math.PI });
  }
  kit.kiosk({ pos: [-(nsHalf + 1.6), 12.5], rotY: Math.PI / 2 });
  for (let i = 0; i < trees; i++) {
    const z = 20 + i * 18;
    kit.tree({ pos: [(nsHalf + 1.2), z], scale: 0.62 + (i % 3) * 0.07 });
    kit.tree({ pos: [-(nsHalf + 1.2), -z], scale: 0.58 + (i % 2) * 0.08 });
  }
  // عربيات واقفة على الرصيف
  const carColors = ['#c9ced3', '#8f1d1d', '#1f3b63', '#d8d3c6', '#2f2f31'];
  for (let i = 0; i < cars; i++) {
    kit.parkedCar({ pos: [-(nsHalf - 1.3), 22 + i * 6.2], rotY: 0, color: carColors[i % carColors.length], taxi: i === 1 });
  }
  // أسلاك كهربا عابرة الشارع (شكل الشوارع المصرية)
  for (let i = 0; i < 3; i++) {
    const z = 16 + i * 26;
    kit.wires({ from: [-(nsHalf + 2.2), 7.6, z], to: [(nsHalf + 2.2), 7.9, z + 1.2], sag: 0.8 });
    kit.wires({ from: [-(nsHalf + 2.2), 6.9, z + 2.4], to: [(nsHalf + 2.2), 7.1, z + 3.1], sag: 0.5 });
  }
  for (let i = 0; i < 4; i++) {
    const x = 16 + i * 24;
    kit.wires({ from: [x, 7.5, -(ewHalf + 2.2)], to: [x + 1.5, 7.8, (ewHalf + 2.2)], sag: 0.8 });
  }

  // حفر وبلاعات
  kit.pothole({ pos: [2.4, 26], r: 1.1 });
  kit.pothole({ pos: [-3.1, -40], r: 0.8 });
  kit.drain({ pos: [(nsHalf - 0.4), 10] });
  kit.drain({ pos: [-(nsHalf - 0.4), -18] });

  kit.commit();

  if (typeof window !== 'undefined' && window.__dbg) console.log('instances', kit.stats.instances, 'buildings', buildings.length);
  const stats = { ...kit.stats, buildings: buildings.length };
  let lodT = 0;
  return {
    root, kit, stats, buildings,
    update(camera, dt = 0) {
      lodT += dt;
      if (lodT > 0.2) { lodT = 0; kit.updateLOD(camera); }
    },
    dispose() { root.dispose(false, true); },
  };
}

export default buildDistrict;
