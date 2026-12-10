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
  const mats = COLORS.map((c) => {
    const m = new StandardMaterial('trMat' + c, scene);
    m.diffuseColor = Color3.FromHexString(c); m.specularColor = new Color3(0.15, 0.15, 0.15);
    return m;
  });

  const glassMat = new StandardMaterial('trGlass', scene);
  glassMat.diffuseColor = new Color3(0.13, 0.16, 0.2);
  glassMat.specularColor = new Color3(0.42, 0.46, 0.52); glassMat.specularPower = 72;
  const tyreMat = new StandardMaterial('trTyre', scene);
  tyreMat.diffuseColor = new Color3(0.07, 0.07, 0.08); tyreMat.specularColor = new Color3(0.05, 0.05, 0.05);

  // عربية مرور بسيطة بس مقروءة: هيكل + كابينة بلون، زجاج، وكاوتش
  function buildCar(i) {
    const shell = [];
    const lower = MeshBuilder.CreateBox('trB', { width: 1.72, height: 0.6, depth: 3.66 }, scene);
    lower.position.y = 0.64; shell.push(lower);
    const cab = MeshBuilder.CreateBox('trC', { width: 1.56, height: 0.52, depth: 1.96 }, scene);
    cab.position.set(0, 1.14, -0.18); shell.push(cab);
    const nose = MeshBuilder.CreateBox('trN', { width: 1.66, height: 0.26, depth: 0.7 }, scene);
    nose.position.set(0, 0.42, 1.55); shell.push(nose);
    const body = Mesh.MergeMeshes(shell, true, true, undefined, false, false);
    body.material = mats[i % mats.length];
    const glass = MeshBuilder.CreateBox('trG', { width: 1.45, height: 0.34, depth: 1.84 }, scene);
    glass.position.set(0, 1.18, -0.18); glass.material = glassMat;
    const ws = [];
    for (const [wx, wz] of [[-0.84, 1.2], [0.84, 1.2], [-0.84, -1.2], [0.84, -1.2]]) {
      const w = MeshBuilder.CreateCylinder('trW', { diameter: 0.62, height: 0.22, tessellation: 12 }, scene);
      w.rotation.z = Math.PI / 2; w.position.set(wx, 0.31, wz); ws.push(w);
    }
    const wheels = Mesh.MergeMeshes(ws, true, true, undefined, false, false);
    wheels.material = tyreMat;
    const root = new TransformNode('trafficCar' + i, scene);
    for (const m of [body, glass, wheels]) { m.parent = root; m.isPickable = false; }
    return root;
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
