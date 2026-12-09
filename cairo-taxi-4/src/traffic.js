// المرور: عربيات ماشية على محاور الشوارع بجسم كينماتيكي بيتصادم مع التاكسي (من 3.1.0: traffic.js)
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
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

  function makeCar(i) {
    const s = STREETS[i % STREETS.length];
    const dir = i % 2 ? 1 : -1;
    const lane = (s.w / 4) * (dir > 0 ? 1 : -1);
    const p0 = taxi.root.position;
    const base = s.axis === 'z' ? p0.z : p0.x;
    const t = near ? Math.max(s.from, Math.min(s.to, base + (i - count / 2) * 7)) : s.from + ((i * 0.137 + 0.1) % 1) * (s.to - s.from);
    const x = s.axis === 'z' ? s.c + lane : t;
    const z = s.axis === 'z' ? t : s.c + lane;

    const body = MeshBuilder.CreateBox('trBody' + i, { width: 1.7, height: 0.9, depth: 3.6 }, scene);
    const roof = MeshBuilder.CreateBox('trRoof' + i, { width: 1.5, height: 0.62, depth: 1.8 }, scene);
    roof.position.y = 0.72; roof.position.z = -0.15;
    const root = Mesh.MergeMeshes([body, roof], true, true, undefined, false, false) || body;
    root.name = 'trafficCar' + i;
    root.material = mats[i % mats.length];
    root.isPickable = false;
    root.position.set(x, 0.75, z);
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
      c.mesh.position.set(x, 0.75, z);
      if (c.rb) c.rb.setNextKinematicTranslation({ x, y: 0.75, z });
    }
  }

  return {
    update, count: cars.length, cars,
    debug: () => cars.slice(0, 4).map((c) => c.mesh.name + ':' + c.mesh.position.x.toFixed(0) + ',' + c.mesh.position.z.toFixed(0) + ':' + 'on').join(' | ')
  };
}
