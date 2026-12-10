// المرور: عربيات ماشية على محاور الشوارع بجسم كينماتيكي بيتصادم مع التاكسي (من 3.1.0: traffic.js)
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { STREETS } from './city.js';

const COLORS = ['#c9ccd2', '#2b2f36', '#8e2b2b', '#25406b', '#6f6a5e', '#e6e6e6'];

export function createTraffic(scene, world, RAPIER, taxi, count) {
  const near = (() => { try { return new URLSearchParams(location.search).has('trnear'); } catch (e) { return false; } })();
  const cars = [];
  // عربية المرور كلها ميش واحد بألوان في الڤيرتكس = دراو كول واحد للعربية
  const carMat = new StandardMaterial('trCarMat', scene);
  carMat.diffuseColor = new Color3(1, 1, 1);
  carMat.specularColor = new Color3(0.22, 0.22, 0.26);
  carMat.specularPower = 48;

  function paint(mesh, hex) {
    const c = Color3.FromHexString(hex);
    const n = mesh.getTotalVertices();
    const arr = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { arr[i * 4] = c.r; arr[i * 4 + 1] = c.g; arr[i * 4 + 2] = c.b; arr[i * 4 + 3] = 1; }
    mesh.setVerticesData('color', arr, false, 4);
    return mesh;
  }

  function buildCar(i) {
    const col = COLORS[i % COLORS.length];
    const parts = [];
    const lower = MeshBuilder.CreateBox('trB', { width: 1.72, height: 0.6, depth: 3.66 }, scene);
    lower.position.y = 0.64; parts.push(paint(lower, col));
    const cab = MeshBuilder.CreateBox('trC', { width: 1.56, height: 0.52, depth: 1.96 }, scene);
    cab.position.set(0, 1.14, -0.18); parts.push(paint(cab, col));
    const nose = MeshBuilder.CreateBox('trN', { width: 1.66, height: 0.26, depth: 0.7 }, scene);
    nose.position.set(0, 0.42, 1.55); parts.push(paint(nose, col));
    const glass = MeshBuilder.CreateBox('trG', { width: 1.60, height: 0.30, depth: 2.00 }, scene);
    glass.position.set(0, 1.16, -0.18); parts.push(paint(glass, '#1b232c'));
    for (const [wx, wz] of [[-0.84, 1.2], [0.84, 1.2], [-0.84, -1.2], [0.84, -1.2]]) {
      const w = MeshBuilder.CreateCylinder('trW', { diameter: 0.62, height: 0.22, tessellation: 8 }, scene);
      w.rotation.z = Math.PI / 2; w.position.set(wx, 0.31, wz); parts.push(paint(w, '#131315'));
    }
    const car = Mesh.MergeMeshes(parts, true, true, undefined, false, false);
    car.material = carMat;
    car.isPickable = false;
    return car;
  }

  function makeCar(i) {
    const s = STREETS[i % STREETS.length];
    const dir = i % 2 ? 1 : -1;
    const lane = (s.w / 4) * (dir > 0 ? 1 : -1);
    const p0 = taxi.root.position;
    const base = s.axis === 'z' ? p0.z : p0.x;
    const t = near ? Math.max(s.from, Math.min(s.to, base + (i - count / 2) * 7)) : s.from + ((i * 0.137 + 0.1) % 1) * (s.to - s.from);
    const x = s.axis === 'z' ? s.c + lane : t;
    const z = s.axis === 'z' ? t : s.c + lane;

    const root = buildCar(i);
    root.name = 'trafficCar' + i;
    root.position.set(x, 0, z);
    root.rotation.y = s.axis === 'z' ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2);

    const rb = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, 0.75, z)
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.85, 0.45, 1.8).setFriction(0.6), rb);

    return { mesh: root, rb, s, dir, lane, t, speed: 8 + (i % 5) * 1.6, axis: s.axis };
  }

  for (let i = 0; i < count; i++) cars.push(makeCar(i));

  function respawnT(c) {
    const p = taxi.root.position;
    const pc = c.axis === 'z' ? p.z : p.x;
    const t = pc + (Math.random() < 0.5 ? -1 : 1) * (30 + Math.random() * 90);
    return Math.max(c.s.from, Math.min(c.s.to, t));
  }

  let first = true;

  function update(dt) {
    if (first) {
      first = false;
      for (const c of cars) c.t = respawnT(c);
    }
    for (const c of cars) {
      c.t += c.speed * c.dir * dt;
      if (c.t > c.s.to || c.t < c.s.from) c.t = respawnT(c);
      const x = c.axis === 'z' ? c.s.c + c.lane : c.t;
      const z = c.axis === 'z' ? c.t : c.s.c + c.lane;
      c.mesh.position.set(x, 0, z);
      if (c.rb) c.rb.setNextKinematicTranslation({ x, y: 0.75, z });
    }
  }

  return {
    update, count: cars.length, cars,
    debug: () => cars.slice(0, 4).map((c) => c.mesh.name + ':' + c.mesh.position.x.toFixed(0) + ',' + c.mesh.position.z.toFixed(0) + ':' + 'on').join(' | ')
  };
}
